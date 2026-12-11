import { Injectable } from "@nestjs/common";
import { DiscoveryService, ModuleRef } from "@nestjs/core";

import { DATABASE_FEATURE_REGISTRATION } from "./database.constants.js";
import type { DatabaseFeatureRegistration } from "./interfaces/database-feature-registration.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import type { EntityRepositoryConstructor } from "./types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "./types/repository-entity.type.js";
import { getRepositoryEntity } from "./utils/get-repository-entity.util.js";
import { registerRepositoryBinding } from "./utils/register-repository-binding.util.js";

type ResolvedDatabaseFeature = Omit<
  DatabaseModuleFeatureOptions,
  "contextName"
>;

/** Collects module-local feature registrations before the root ORM discovers metadata. */
@Injectable()
export class DatabaseFeatureRegistry {
  private readonly features = new Map<
    string,
    Promise<ResolvedDatabaseFeature[]>
  >();

  constructor(private readonly discoveryService: DiscoveryService) {}

  /**
   * Resolves each feature registration once per application and connection.
   * @param contextName - Target database connection name.
   * @returns Resolved features contributed by imported modules.
   */
  resolve(contextName = "default"): Promise<ResolvedDatabaseFeature[]> {
    let pending = this.features.get(contextName);
    if (!pending) {
      pending = this.collect(contextName);
      this.features.set(contextName, pending);
    }
    return pending;
  }

  /**
   * Reads class tokens before ORM startup, while repository factories still await EntityManager.
   * @returns Entity bindings for the application's EntityManager.
   */
  getRepositoryBindings() {
    const bindings = new Map<RepositoryEntity, EntityRepositoryConstructor>();
    for (const { token, metatype } of this.discoveryService.getProviders()) {
      if (typeof token !== "function") {
        continue;
      }
      const repository = token as EntityRepositoryConstructor;
      const entity = getRepositoryEntity(repository);
      if (entity && "useFactory" in token && token.useFactory === metatype) {
        registerRepositoryBinding(bindings, entity, repository);
      }
    }
    return bindings;
  }

  private async collect(
    contextName: string,
  ): Promise<ResolvedDatabaseFeature[]> {
    const features: ResolvedDatabaseFeature[] = [];
    for (const wrapper of this.discoveryService.getProviders()) {
      if (wrapper.token !== DATABASE_FEATURE_REGISTRATION) {
        continue;
      }
      const registration = wrapper.instance as DatabaseFeatureRegistration;
      if (registration.contextName !== contextName) {
        continue;
      }
      const moduleRef = wrapper.host?.providers.get(ModuleRef)
        ?.instance as ModuleRef;
      features.push(await registration.resolve(moduleRef));
    }
    return features;
  }
}
