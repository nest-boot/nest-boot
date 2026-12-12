import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  GraphQLSchemaTransformer,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import {
  CONNECTION_DEFINITION_EXTENSION,
  type ConnectionClass,
  Count,
  getConnectionFilterInput,
  getConnectionMetadata,
  parseConnectionQuery,
} from "@nest-boot/graphql-connection";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  coerceInputValue,
  getNullableType,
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
      [MapperKind.MUTATION_ROOT_FIELD]: () => undefined,
      [MapperKind.SUBSCRIPTION_ROOT_FIELD]: () => undefined,
    });
  }

  private configure(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    parentType: string,
  ) {
    const definition =
      field.args?.filter?.extensions?.[CONNECTION_DEFINITION_EXTENSION];
    const returnType = getNullableType(field.type);
    if (typeof definition !== "function" || !isObjectType(returnType)) {
      return;
    }

    const metadata = getConnectionMetadata(
      (definition as () => ConnectionClass<object>)(),
    );
    const count = returnType.name === Count.name;
    const matches = [
      ...this.customViewRegistryService.registeredResources(),
    ].filter(
      (resource) =>
        resource.metadata === metadata &&
        (count || returnType.name === resource.publicName),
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
        this.expand(args, info, configured, resource, count),
    );
  }

  private async expand(
    args: Record<string, unknown>,
    info: GraphQLResolveInfo,
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    resource: Resource,
    count: boolean,
  ) {
    if (!Object.hasOwn(args, "customViewId")) {
      return args;
    }
    const { customViewId, ...expanded } = args;
    if (customViewId == null) {
      return expanded;
    }
    const view = await this.service.get(customViewId as string, resource.key);
    if (!view) {
      throw new NotFoundException("Custom view not found");
    }
    const definition = view.definition;
    const query = args.query as string | undefined;
    if (definition.query?.trim()) {
      try {
        parseConnectionQuery(definition.query, resource.metadata);
        if (query?.trim()) {
          parseConnectionQuery(query, resource.metadata);
        }
      } catch {
        throw new BadRequestException(
          "Invalid search expression for this resource",
        );
      }
      if (query?.trim()) {
        // Group independently valid expressions, keeping quoted tokens on their own side.
        expanded.query = `(${definition.query}) AND\n(${query})`;
      } else {
        expanded.query = definition.query;
      }
    }
    const filter = field.args?.filter;
    if (definition.filter != null && filter) {
      const input =
        args.filter == null
          ? definition.filter
          : {
              $and: [definition.filter, getConnectionFilterInput(args.filter)],
            };
      expanded.filter = coerceInputValue(input, filter.type, () => {
        throw new BadRequestException("Invalid saved view filter");
      });
    }
    if (!count && definition.orderBy != null) {
      const order = field.args?.orderBy;
      const supplied = info.fieldNodes[0].arguments?.find(
        (arg) => arg.name.value === "orderBy",
      )?.value;
      const explicit =
        supplied &&
        (supplied.kind !== Kind.VARIABLE ||
          Object.hasOwn(info.variableValues, supplied.name.value));
      if (order && (!explicit || args.orderBy == null)) {
        expanded.orderBy = coerceInputValue(
          definition.orderBy,
          order.type,
          () => {
            throw new BadRequestException("Invalid saved view orderBy");
          },
        );
      }
    }
    return expanded;
  }
}
