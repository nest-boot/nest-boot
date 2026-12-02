import { Inject, Injectable, type Type } from "@nestjs/common";
import { DiscoveryService, ModuleRef } from "@nestjs/core";

import { DATABASE_FEATURE_ENTITIES } from "./database-entities.module.js";
import type { DatabaseEntityLoader } from "./interfaces/database-entity-loader.interface.js";
import type { DatabaseEntityMapping } from "./interfaces/database-entity-mapping.interface.js";

/** Collects module-local registrations before the root ORM discovers metadata. */
@Injectable()
export class DatabaseEntityRegistry {
  private readonly registrations = new Map<
    string,
    Promise<DatabaseEntityMapping[]>
  >();

  constructor(
    @Inject(DiscoveryService)
    private readonly discoveryService: DiscoveryService,
  ) {}

  /**
   * Resolves each feature factory once per application and connection.
   * @param contextName - Target database connection.
   * @returns Entity mappings contributed by imported feature modules.
   */
  getMappings(contextName = "default"): Promise<DatabaseEntityMapping[]> {
    let pending = this.registrations.get(contextName);
    if (!pending) {
      pending = this.collect(contextName);
      this.registrations.set(contextName, pending);
    }
    return pending;
  }

  private async collect(contextName: string): Promise<DatabaseEntityMapping[]> {
    const mappings: DatabaseEntityMapping[] = [];
    for (const provider of this.discoveryService.getProviders()) {
      if (provider.token !== DATABASE_FEATURE_ENTITIES) {
        continue;
      }
      const registration = provider.instance as {
        loader: Type<DatabaseEntityLoader>;
        contextName?: string;
      };
      if ((registration.contextName ?? "default") !== contextName) {
        continue;
      }
      const moduleRef = provider.host?.providers.get(ModuleRef)
        ?.instance as ModuleRef;
      const loader = await moduleRef.create(registration.loader);
      const result = await loader.load();
      if (result) {
        mappings.push(Array.isArray(result) ? { entities: result } : result);
      }
    }
    return mappings;
  }
}
