import { Configuration, EntityManager, MikroORM } from "@mikro-orm/core";
import { type Provider, type Type } from "@nestjs/common";

import {
  DATABASE_ENTITY_MANAGER,
  DATABASE_ORM,
} from "../database.constants.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Builds alias providers for driver-specific `MikroORM` and `EntityManager` tokens
 * when `driver` is supplied to `DatabaseModule.forRoot` / `forRootAsync`.
 * @param driver - MikroORM database driver constructor.
 * @returns Driver-specific alias providers and exported tokens.
 */
export function createDriverProviders(
  driver: NonNullable<DatabaseModuleOptions["driver"]>,
): { providers: Provider[]; exports: Type[] } {
  const driverEm = new Configuration({ driver }, false)
    .getDriver()
    .createEntityManager();
  const ormClass = driverEm.getDriver().getORMClass() as Type<MikroORM>;
  const emClass = driverEm.constructor as Type<EntityManager>;

  const providers: Provider[] = [];
  const exports: Type[] = [];

  if (ormClass !== MikroORM) {
    providers.push({ provide: ormClass, useExisting: DATABASE_ORM });
    exports.push(ormClass);
  }

  if (emClass !== EntityManager) {
    providers.push({
      provide: emClass,
      useExisting: DATABASE_ENTITY_MANAGER,
    });
    exports.push(emClass);
  }

  return { providers, exports };
}
