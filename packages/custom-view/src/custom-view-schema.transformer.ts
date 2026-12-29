import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { nullOnInvalidId } from "@nest-boot/database";
import {
  GraphQLSchemaTransformer,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import {
  BULK_ARGS_EXTENSION,
  CONNECTION_DEFINITION_EXTENSION,
  type ConnectionClass,
  Count,
  getConnectionMetadata,
  intersectConnectionFilters,
  parseConnectionQuery,
} from "@nest-boot/graphql-connection";
import { BadRequestException } from "@nestjs/common";
import {
  coerceInputValue,
  getNullableType,
  GraphQLError,
  type GraphQLFieldConfig,
  GraphQLID,
  type GraphQLResolveInfo,
  type GraphQLSchema,
  isObjectType,
  Kind,
} from "graphql";

import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import type { UserCustomViewService } from "./services/user-custom-view.service.js";
import type { WorkspaceCustomViewService } from "./services/workspace-custom-view.service.js";
import type { describeViewResource } from "./utils/describe-view-resource.util.js";

type Resource = ReturnType<typeof describeViewResource>;

export class CustomViewSchemaTransformer extends GraphQLSchemaTransformer {
  constructor(
    private readonly customViewRegistryService: CustomViewRegistryService,
    private readonly scope: Resource["scope"],
    private readonly service:
      | UserCustomViewService
      | WorkspaceCustomViewService,
  ) {
    super();
  }

  override transform(schema: GraphQLSchema): GraphQLSchema {
    return mapSchema(schema, {
      [MapperKind.COMPOSITE_FIELD]: (field, name, parentType) =>
        this.configure(field, name, parentType),
      [MapperKind.MUTATION_ROOT_FIELD]: (field, name, parentType) =>
        this.configure(field, name, parentType, true),
      [MapperKind.SUBSCRIPTION_ROOT_FIELD]: () => undefined,
    });
  }

  private configure(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    parentType: string,
    mutation = false,
  ) {
    const extensions = field.args?.filter?.extensions;
    const definition = extensions?.[CONNECTION_DEFINITION_EXTENSION];
    const bulk = extensions?.[BULK_ARGS_EXTENSION] === true;
    if (typeof definition !== "function" || mutation !== bulk) {
      return;
    }
    const returnType = getNullableType(field.type);
    const returnName = isObjectType(returnType) ? returnType.name : undefined;
    if (!bulk && !returnName) {
      return;
    }

    const metadata = getConnectionMetadata(
      (definition as () => ConnectionClass<object>)(),
    );
    const selectionOnly = bulk || returnName === Count.name;
    const matches = [
      ...this.customViewRegistryService.registeredResources(),
    ].filter(
      (resource) =>
        resource.metadata === metadata &&
        (selectionOnly || returnName === resource.publicName),
    );
    const [resource] = matches;
    if (!resource) {
      return;
    }
    if (matches.length > 1) {
      throw new Error(
        `Ambiguous custom view resource on ${parentType}.${name}`,
      );
    }
    if (resource.scope !== this.scope) {
      return;
    }
    if (field.args?.customViewId) {
      throw new Error(`${parentType}.${name} already declares customViewId`);
    }
    return withFieldArgsTransform(
      {
        ...field,
        args: {
          ...field.args,
          customViewId: {
            type: GraphQLID,
            description: "Apply a visible saved view for this resource.",
          },
        },
      },
      (args, info, configured) =>
        this.expand(args, info, configured, resource, selectionOnly),
    );
  }

  private async expand(
    args: Record<string, unknown>,
    info: Pick<GraphQLResolveInfo, "fieldNodes" | "variableValues">,
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    resource: Resource,
    selectionOnly: boolean,
  ) {
    if (!Object.hasOwn(args, "customViewId")) {
      return args;
    }
    const { customViewId, ...expanded } = args;
    if (customViewId == null) {
      return expanded;
    }
    const view = await this.service
      .get(customViewId as string, resource.key)
      .catch((error: unknown) => {
        return error instanceof BadRequestException
          ? null
          : nullOnInvalidId(error);
      });
    if (!view) {
      throw new GraphQLError("Invalid customViewId", {
        extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
      });
    }
    const definition = view.definition;
    const query = args.query as string | undefined;
    if (definition.query?.trim()) {
      let effectiveQuery = definition.query;
      try {
        if (query?.trim()) {
          // Validate each side before grouping, then enforce limits on the intersection.
          parseConnectionQuery(definition.query, resource.metadata);
          parseConnectionQuery(query, resource.metadata);
          effectiveQuery = `(${definition.query}) AND\n(${query})`;
        }
        parseConnectionQuery(effectiveQuery, resource.metadata);
      } catch (error) {
        if (
          !(error instanceof GraphQLError) ||
          error.extensions.code !== "BAD_USER_INPUT"
        ) {
          throw error;
        }
        throw new GraphQLError(error.message, {
          extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
        });
      }
      expanded.query = effectiveQuery;
    }
    const filter = field.args?.filter;
    if (definition.filter != null && filter) {
      try {
        expanded.filter = intersectConnectionFilters(
          filter.type,
          definition.filter,
          args.filter,
        );
      } catch {
        throw new GraphQLError(
          "The resulting filter is invalid or exceeds the connection limits",
          { extensions: { code: "BAD_USER_INPUT", http: { status: 400 } } },
        );
      }
    }
    if (!selectionOnly && definition.orderBy != null) {
      const order = field.args?.orderBy;
      const supplied = info.fieldNodes[0].arguments?.find(
        (arg) => arg.name.value === "orderBy",
      )?.value;
      const explicit =
        supplied &&
        (supplied.kind !== Kind.VARIABLE ||
          Object.hasOwn(info.variableValues.coerced, supplied.name.value));
      if (order && (!explicit || args.orderBy == null)) {
        const orderBy = coerceInputValue(definition.orderBy, order.type);
        if (orderBy === undefined) {
          throw new GraphQLError("Invalid saved view orderBy", {
            extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
          });
        }
        expanded.orderBy = orderBy;
      }
    }
    return expanded;
  }
}
