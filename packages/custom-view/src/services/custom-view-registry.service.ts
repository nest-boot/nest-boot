import { authorize } from "@nest-boot/auth";
import { registerEnumType } from "@nest-boot/graphql";
import { parseConnectionQuery } from "@nest-boot/graphql-connection";
import { BadRequestException, Injectable } from "@nestjs/common";
import { DiscoveryService } from "@nestjs/core";
import { z } from "zod";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "../custom-view.constants.js";
import type { CustomViewDefinition } from "../dtos/custom-view-definition.input.js";
import {
  CustomViewResourceType,
  UserCustomViewResourceType,
  WorkspaceCustomViewResourceType,
} from "../enums/custom-view-resource-type.enum.js";
import {
  customViewDefinitionSchema,
  customViewNameSchema,
} from "../schemas/custom-view-definition.schema.js";
import type { CustomViewScopeType } from "../types/custom-view-scope-type.type.js";
import type { describeViewResource } from "../utils/describe-view-resource.util.js";

type Resource = ReturnType<typeof describeViewResource>;

@Injectable()
export class CustomViewRegistryService {
  private readonly resources = new Map<string, Resource>();

  constructor(discoveryService: DiscoveryService) {
    for (const provider of discoveryService.getProviders()) {
      if (provider.token !== CUSTOM_VIEW_FEATURE_RESOURCES) {
        continue;
      }
      for (const resource of provider.instance as Resource[]) {
        if (this.resources.has(resource.key)) {
          throw new Error(`Duplicate custom view resource: ${resource.key}`);
        }
        this.resources.set(resource.key, resource);
      }
    }
    this.registerEnum(CustomViewResourceType);
    this.registerEnum(UserCustomViewResourceType, "user");
    this.registerEnum(WorkspaceCustomViewResourceType, "workspace");
  }

  registeredResources() {
    return this.resources.values();
  }

  private registerEnum(
    values: Record<string, string>,
    scope?: CustomViewScopeType,
  ) {
    const keys = [...this.resources.values()]
      .filter((resource) => !scope || scope === resource.scope)
      .map((resource) => resource.key)
      .sort();
    if (!keys.length) {
      return;
    }
    const prefix =
      scope === "user" ? "User" : scope === "workspace" ? "Workspace" : "";
    if (Object.keys(values).length) {
      if (
        Object.keys(values).length !== keys.length ||
        keys.some((key) => values[key] !== key)
      ) {
        throw new Error(
          "Custom view resources have changed. Start a new process to build a different schema.",
        );
      }
      return;
    }
    Object.assign(values, Object.fromEntries(keys.map((key) => [key, key])));
    registerEnumType(values, {
      name: prefix + "CustomViewResourceType",
      description: "Registered list resources for saved views.",
      valuesMap: Object.fromEntries(
        keys.map((key) => [key, { description: `Views of ${key} resources.` }]),
      ),
    });
  }

  id(value: string) {
    if (!z.uuid().safeParse(value).success) {
      throw new BadRequestException("Invalid custom view ID");
    }
    return value;
  }

  private name(value: string) {
    const result = customViewNameSchema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(
        "View name must contain 1 to 255 characters",
      );
    }
    return result.data;
  }

  shared(value: boolean | undefined) {
    if (value === undefined) {
      return false;
    }
    if (typeof value !== "boolean") {
      throw new BadRequestException("Expected a boolean for shared");
    }
    return value;
  }

  fields(
    scope: CustomViewScopeType,
    key: string,
    input: { name: string; definition: CustomViewDefinition },
  ) {
    return {
      name: this.name(input.name),
      definition: this.validate(scope, key, input.definition),
    };
  }

  updateFields(
    scope: CustomViewScopeType,
    view: {
      name: string;
      definition: CustomViewDefinition;
      resourceType: string;
    },
    input: { name?: string; definition?: CustomViewDefinition },
  ) {
    if (input.name !== undefined) {
      view.name = this.name(input.name);
    }
    if (input.definition !== undefined) {
      view.definition = this.validate(
        scope,
        view.resourceType,
        input.definition,
      );
    }
  }

  require(scope: CustomViewScopeType, key: string) {
    const resource = this.resources.get(key);
    if (resource?.scope !== scope) {
      throw new BadRequestException(
        "Unknown custom view resource for this scope",
      );
    }
    authorize("read", resource.subject);
    return resource;
  }

  private validate(
    scope: CustomViewScopeType,
    key: string,
    input: CustomViewDefinition,
  ) {
    const { metadata } = this.require(scope, key);
    const result = customViewDefinitionSchema.safeParse(input);
    if (!result.success) {
      throw new BadRequestException("Invalid view definition");
    }
    const { query, filter, orderBy } = result.data;
    if (orderBy) {
      const { field } = orderBy;
      const sortable = metadata.fieldOptionsMap.get(
        field.toLowerCase(),
      )?.sortable;
      if (
        field !== field.toUpperCase() ||
        !(field === "ID" ? sortable !== false : sortable === true)
      ) {
        throw new BadRequestException("Unknown sort field");
      }
    }
    try {
      if (filter) {
        metadata.filterQuerySchema.parse(filter);
      }
      parseConnectionQuery(query, metadata);
    } catch {
      throw new BadRequestException(
        "Invalid filter or search expression for this resource",
      );
    }
    // Persist public variables, since parsing can replace field paths and normalize dates.
    return input;
  }
}
