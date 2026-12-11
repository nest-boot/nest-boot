import { GraphQLQueryFieldFeature } from "@nest-boot/graphql";
import {
  CONNECTION_DEFINITION_EXTENSION,
  type ConnectionClass,
  Count,
  getConnectionFilterInput,
  getConnectionMetadata,
  parseConnectionQuery,
} from "@nest-boot/graphql-connection";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  coerceInputValue,
  type GraphQLFieldConfig,
  GraphQLID,
  type GraphQLResolveInfo,
  Kind,
} from "graphql";

import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import { UserCustomViewService } from "./services/user-custom-view.service.js";
import { WorkspaceCustomViewService } from "./services/workspace-custom-view.service.js";
import type { describeViewResource } from "./utils/describe-view-resource.util.js";

const resourceExtension = "nestBootCustomViewResource";
type Resource = ReturnType<typeof describeViewResource>;

@Injectable()
export class CustomViewQueryFeature extends GraphQLQueryFieldFeature {
  constructor(
    private readonly customViewRegistryService: CustomViewRegistryService,
    private readonly userCustomViewService: UserCustomViewService,
    private readonly workspaceCustomViewService: WorkspaceCustomViewService,
  ) {
    super();
  }

  override configure(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    returnType: unknown,
    parentType: string,
  ) {
    const definition =
      field.args?.filter?.extensions?.[CONNECTION_DEFINITION_EXTENSION];
    if (typeof definition !== "function") {
      return;
    }

    const metadata = getConnectionMetadata(
      (definition as () => ConnectionClass<object>)(),
    );
    const matches = [
      ...this.customViewRegistryService.registeredResources(),
    ].filter(
      (resource) =>
        resource.metadata === metadata &&
        (returnType === Count || returnType === resource.connection),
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
    const existing = field.args?.customViewId;
    if (existing?.extensions?.[resourceExtension]) {
      return;
    }
    if (existing) {
      throw new Error(`${parentType}.${name} already declares customViewId`);
    }
    return {
      ...field,
      args: {
        ...field.args,
        customViewId: {
          type: GraphQLID,
          description: "Apply a visible saved view for this resource.",
          extensions: {
            [resourceExtension]: () => ({
              resource,
              count: returnType === Count,
            }),
          },
        },
      },
    };
  }

  override prepareArgs(field: Readonly<GraphQLFieldConfig<unknown, unknown>>) {
    const registration = field.args?.customViewId?.extensions?.[
      resourceExtension
    ] as (() => { resource: Resource; count: boolean }) | undefined;
    if (!registration) {
      return undefined;
    }
    const { resource, count } = registration();
    return async (args: Record<string, unknown>, info: GraphQLResolveInfo) => {
      if (!Object.hasOwn(args, "customViewId")) {
        return args;
      }
      const { customViewId, ...expanded } = args;
      if (customViewId == null) {
        return expanded;
      }
      const service =
        resource.scope === "user"
          ? this.userCustomViewService
          : this.workspaceCustomViewService;
      const view = await service.get(customViewId as string, resource.key);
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
                $and: [
                  definition.filter,
                  getConnectionFilterInput(args.filter),
                ],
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
    };
  }
}
