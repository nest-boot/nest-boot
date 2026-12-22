import type { Constructor } from "@mikro-orm/core";
import { type BaseEntity, DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Module } from "@nestjs/common";
import { v7 } from "uuid";

import { HistoryCoreModule } from "./history-core.module.js";
import { HistorySubscriber } from "./subscribers/history.subscriber.js";
import type { HistoryEntity } from "./types/history-entity.type.js";

/** Registers snapshot entities and captures their sources on ORM flush. */
@Module({})
export class HistoryModule {
  /**
   * Adds history tables and binds them to the shared subscriber.
   * @param entities - Concrete history entities.
   * @returns The feature module with database providers.
   */
  static forFeature(
    entities: readonly Constructor<HistoryEntity<BaseEntity>>[],
  ): DynamicModule {
    const database = DatabaseModule.forFeature({
      entities: [...entities],
      primaryKey: { type: "uuid", generate: v7 },
      discovery: {
        afterDiscovered(metadata) {
          // MikroORM does not inherit readonly from abstract base classes.
          for (const entity of entities) {
            metadata.get(entity).readonly = true;
          }
        },
      },
    });
    return {
      module: HistoryModule,
      imports: [HistoryCoreModule, database],
      providers: [
        {
          provide: Symbol("historyRegistration"),
          inject: [HistorySubscriber],
          useFactory: (subscriber: HistorySubscriber) => {
            for (const entity of entities) {
              subscriber.register(entity);
            }
            return entities;
          },
        },
      ],
      exports: [database],
    };
  }
}
