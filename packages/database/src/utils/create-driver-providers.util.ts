import { Configuration, EntityManager, MikroORM } from "@mikro-orm/core";
import { type Provider, type Type } from "@nestjs/common";

import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Builds alias providers for driver-specific `MikroORM` and `EntityManager` tokens
 * when `driver` or `driverHint` is supplied to `DatabaseModule.forRoot` / `forRootAsync`.
 * @param driver - MikroORM database driver constructor, when specified.
 * @returns Driver-specific alias providers and exported tokens.
 */
export function createDriverProviders(
  driver?: DatabaseModuleOptions["driver"],
): { providers: Provider[]; exports: Type[] } {
  if (!driver) {
    return { providers: [], exports: [] };
  }

  const driverEm = new Configuration({ driver }, false)
    .getDriver()
    .createEntityManager();
  const ormClass = driverEm.getDriver().getORMClass() as Type<MikroORM>;
  const emClass = driverEm.constructor as Type<EntityManager>;

  const providers: Provider[] = [];
  const exports: Type[] = [];

  if (ormClass !== MikroORM) {
    providers.push({
      provide: ormClass,
      inject: [MikroORM],
      useFactory: (orm: MikroORM) => orm,
    });
    exports.push(ormClass);
  }

  if (emClass !== EntityManager) {
    providers.push({
      provide: emClass,
      inject: [EntityManager],
      useFactory: (em: EntityManager) => em,
    });
    exports.push(emClass);
  }

  return { providers, exports };
}
