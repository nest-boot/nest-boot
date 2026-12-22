import {
  type EntityCtor,
  type EventArgs,
  type EventSubscriber,
  MikroORM,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { BaseEntity, EntityPrimaryKey } from "@nest-boot/database";
import { Inject, Injectable } from "@nestjs/common";

import type { HistoryDefinition } from "../interfaces/history-definition.interface.js";
import { HISTORY_DEFINITION } from "../utils/create-history-entity.util.js";
import { snapshotQuery } from "../utils/snapshot-query.util.js";

interface Registration {
  fields: string[];
  sql: string;
  generateId: EntityPrimaryKey["generate"];
}

/** Captures inserts and updates to tracked properties during a unit-of-work flush. */
@Injectable()
export class HistorySubscriber implements EventSubscriber<BaseEntity> {
  private readonly registrations = new Map<
    EntityCtor<BaseEntity>,
    Map<EntityCtor<BaseEntity>, Registration>
  >();

  constructor(@Inject(MikroORM) private readonly orm: MikroORM) {
    orm.em.getEventManager().registerSubscriber(this);
  }

  /**
   * Binds a concrete snapshot class once, even across multiple feature imports.
   * @param history - Concrete entity derived from createHistoryEntity.
   * @throws {TypeError} If the class lacks a snapshot mapping or ID generator.
   */
  register(history: EntityCtor<BaseEntity>) {
    const definition = Reflect.getMetadata(HISTORY_DEFINITION, history) as
      | HistoryDefinition
      | undefined;
    if (!definition) {
      throw new TypeError(
        `${history.name} must extend createHistoryEntity(source)`,
      );
    }
    const { source, fields } = definition;
    const metadata = this.orm.getMetadata();
    const snapshot = metadata.get(history);
    // BaseEntity and feature-specific keys both install a zero-argument generator.
    const generateId = snapshot.properties.id.onCreate as
      | EntityPrimaryKey["generate"]
      | undefined;
    if (!generateId) {
      throw new TypeError(`${history.name} requires an ID generator`);
    }
    const sql = snapshotQuery(
      this.orm.em.getDriver().getPlatform(),
      metadata.get(source),
      snapshot,
      definition,
    );
    if (!this.registrations.has(source)) {
      this.registrations.set(source, new Map());
    }
    this.registrations.get(source)?.set(history, { fields, sql, generateId });
  }

  /**
   * Captures the initial state.
   * @param args - Insert event in the writing entity manager.
   * @returns Completion of the snapshot write.
   */
  afterCreate(args: EventArgs<BaseEntity>) {
    return this.capture(args);
  }

  /**
   * Captures changes to the selected columns.
   * @param args - Update event in the writing entity manager.
   * @returns Completion of the snapshot write.
   */
  afterUpdate(args: EventArgs<BaseEntity>) {
    return this.capture(args, args.changeSet?.payload ?? {});
  }

  /**
   * Runs in the transaction of the source write.
   * @param args - Persistence event.
   * @param payload - Properties written by this update. Omitted on creation.
   */
  private async capture(args: EventArgs<BaseEntity>, payload?: object) {
    const { em, entity, meta } = args;
    const registered = this.registrations.get(meta.class);
    if (!registered) {
      return;
    }
    for (const { sql, fields, generateId } of registered.values()) {
      const changedFields = payload
        ? fields.filter((field) => Object.hasOwn(payload, field))
        : fields;
      if (!changedFields.length) {
        continue;
      }
      // eslint-disable-next-line nest-boot/database-no-raw-sql -- Copy the persisted snapshot in the source transaction without recursively flushing.
      await (em as SqlEntityManager).execute(
        sql,
        [
          generateId(),
          em.getPlatform().marshallArray(changedFields),
          entity.id,
        ],
        "run",
      );
    }
  }
}
