/* eslint-disable @typescript-eslint/no-generated-empty-object-type -- MikroORM QueryOrderMap resolves its fields only after the entity generic is supplied. */
import {
  type EntityManager,
  type EntityMetadata,
  type FilterQuery,
  type FindOneOrFailOptions,
  type IndexFilterQuery,
  type Loaded,
  type PopulatePath,
  QueryOrder,
  type QueryOrderMap,
  type Reference,
  wrap,
} from "@mikro-orm/core";
import { SqlEntityRepository } from "@mikro-orm/sql";

import { BaseEntity } from "../entities/base.entity.js";
import type { ChunkByIdOptions } from "../types/chunk-by-id-options.type.js";
import type { IdOrEntity } from "../types/id-or-entity.type.js";
import { createRepositoryLoader } from "../utils/create-repository-loader.util.js";
import { getManagedRepository } from "../utils/get-managed-repository.util.js";
import { resolveFailHandler } from "../utils/resolve-fail-handler.util.js";

/**
 * Generic custom MikroORM SQL repository for {@link BaseEntity} subclasses with
 * contextual DataLoader batching for UUID `id` lookups and keyset-paginated chunk iteration.
 * @template Entity - The `BaseEntity` subclass managed by this repository.
 */
export class EntityRepository<
  Entity extends BaseEntity = BaseEntity,
> extends SqlEntityRepository<Entity> {
  /**
   * Uses this entity's repository on an explicitly forked manager or transaction.
   * @param manager - Manager owning the identity map and database session.
   * @returns The repository bound to that manager.
   */
  withManager(manager: EntityManager) {
    return getManagedRepository(manager, this.entityName);
  }

  static readonly #uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  #isBaseEntityTarget(meta: EntityMetadata<Entity> | undefined): boolean {
    return (
      typeof this.entityName === "function" &&
      (this.entityName === BaseEntity ||
        this.entityName.prototype instanceof BaseEntity) &&
      (!meta || (meta.primaryKeys.length === 1 && meta.primaryKeys[0] === "id"))
    );
  }

  readonly #load = createRepositoryLoader<string, Loaded<Entity> | null>(
    async (em, ids, schema) => {
      // Let the database check visibility even when MikroORM already manages the entity.
      const uniqueIds = [...new Set(ids)];
      const rows = await em.find(
        this.entityName,
        { id: { $in: uniqueIds } } as unknown as FilterQuery<Entity>,
        {
          ...(schema !== undefined ? { schema } : {}),
          limit: uniqueIds.length,
        },
      );
      const removed = em.getUnitOfWork().getRemoveStack();
      const entities = new Map<string, Loaded<Entity>>();
      for (const row of rows) {
        if (!removed.has(row)) {
          entities.set(row.id.toLowerCase(), row);
        }
      }
      return ids.map((id) => entities.get(id) ?? null);
    },
  );

  /**
   * Loads a single {@link BaseEntity} by its UUID `id` string or entity instance,
   * batching concurrent lookups within the same manager, session and schema.
   * @param idOrEntity - The UUID primary key string or entity instance to load.
   * @returns The loaded entity or `null` if not found or if the input is not a valid UUID.
   */
  async load(idOrEntity: IdOrEntity<Entity>): Promise<Loaded<Entity> | null> {
    const rootEm = this.getEntityManager();
    const em = rootEm.getContext?.() ?? rootEm;
    const meta = em.getMetadata?.().find(this.entityName);
    if (!this.#isBaseEntityTarget(meta)) {
      throw new Error(
        `load requires a BaseEntity with a single "id" primary key on ${this.getEntityName()}.`,
      );
    }

    let rawId: unknown;
    if (typeof idOrEntity === "string") {
      rawId = idOrEntity;
    } else if (typeof idOrEntity === "object" && idOrEntity !== null) {
      this.validateRepositoryType(idOrEntity, "load");
      rawId =
        (
          wrap(idOrEntity, true) as { getPrimaryKey?: () => unknown }
        )?.getPrimaryKey?.() ?? idOrEntity.id;
    } else {
      return null;
    }

    if (
      typeof rawId !== "string" ||
      !EntityRepository.#uuidPattern.test(rawId)
    ) {
      return null;
    }

    const id = rawId.toLowerCase();
    if (
      (rootEm as { config?: { get?: (key: string) => unknown } }).config?.get?.(
        "disableIdentityMap",
      ) ||
      (em as { config?: { get?: (key: string) => unknown } }).config?.get?.(
        "disableIdentityMap",
      )
    ) {
      return await super.findOne({ id } as unknown as FilterQuery<Entity>);
    }

    return await this.#load(em, id, meta?.schema);
  }

  /**
   * Loads a single {@link BaseEntity} by its UUID `id` string or entity instance via {@link load},
   * throwing `NotFoundException` (or a custom error from `options.failHandler`) when missing.
   * @param idOrEntity - The UUID primary key string or entity instance to load.
   * @param options - Optional fail handler override.
   * @returns The loaded entity.
   * @throws {NotFoundException} When no matching entity is found and no custom `failHandler` is supplied.
   */
  async loadOrFail(
    idOrEntity: IdOrEntity<Entity>,
    options?: Pick<FindOneOrFailOptions<Entity>, "failHandler">,
  ): Promise<Loaded<Entity>> {
    const entity = await this.load(idOrEntity);
    if (entity === null) {
      const rootEm = this.getEntityManager();
      const em = rootEm.getContext?.() ?? rootEm;
      const where =
        typeof idOrEntity === "string"
          ? idOrEntity
          : ((
              wrap(idOrEntity, true) as { getPrimaryKey?: () => unknown }
            )?.getPrimaryKey?.() ?? idOrEntity?.id);
      const failHandler = resolveFailHandler<Entity>(
        rootEm,
        em,
        options?.failHandler,
      );
      throw failHandler(this.getEntityName(), where);
    }
    return entity;
  }

  /**
   * Finds the first entity matching `where`, throwing NestJS `NotFoundException` by default if none exists.
   * @param where - Primary key, entity instance, or filter query.
   * @param options - Optional MikroORM find-one-or-fail options.
   * @returns The found entity.
   * @throws {NotFoundException} When no matching entity is found and no custom `failHandler` is supplied.
   */
  override findOneOrFail<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
    Using extends string = never,
  >(
    where: [Using] extends [never]
      ? FilterQuery<Entity>
      : IndexFilterQuery<Entity, Using>,
    options?: FindOneOrFailOptions<Entity, Hint, Fields, Excludes> & {
      using?: Using | Using[];
    },
  ): Promise<Loaded<Entity, Hint, Fields, Excludes>>;
  override findOneOrFail<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
  >(
    where: Reference<Entity>,
    options?: FindOneOrFailOptions<Entity, Hint, Fields, Excludes>,
  ): Promise<Loaded<Entity, Hint, Fields, Excludes>>;
  override async findOneOrFail<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
    Using extends string = never,
  >(
    where:
      | ([Using] extends [never]
          ? FilterQuery<Entity>
          : IndexFilterQuery<Entity, Using>)
      | Reference<Entity>,
    options?: FindOneOrFailOptions<Entity, Hint, Fields, Excludes> & {
      using?: Using | Using[];
    },
  ): Promise<Loaded<Entity, Hint, Fields, Excludes>> {
    const rootEm = this.getEntityManager();
    const em = rootEm.getContext?.() ?? rootEm;
    return await super.findOneOrFail(where as FilterQuery<Entity>, {
      ...options,
      failHandler: resolveFailHandler<Entity>(
        rootEm,
        em,
        options?.failHandler,
        options?.strict,
      ),
    });
  }

  /**
   * Iterates over {@link BaseEntity} records in ascending `id` chunks for batch processing.
   * @param where - Filter query narrowing the rows to scan.
   * @param options - Find options (`limit` controls chunk size).
   * @param callback - Async callback invoked for each non-empty chunk.
   * @returns This repository instance for chaining.
   */
  async chunkById<
    Hint extends string = never,
    Fields extends string = PopulatePath.ALL,
    Excludes extends string = never,
  >(
    where: FilterQuery<NoInfer<Entity>>,
    options: ChunkByIdOptions<Entity, Hint, Fields, Excludes>,
    callback: (
      entities: Loaded<Entity, Hint, Fields, Excludes>[],
    ) => Promise<void>,
  ): Promise<this> {
    if (
      options.limit !== undefined &&
      (!Number.isInteger(options.limit) || options.limit <= 0)
    ) {
      throw new RangeError("chunkById limit must be a positive integer.");
    }
    const rootEm = this.getEntityManager();
    const em = rootEm.getContext?.() ?? rootEm;
    const meta = em.getMetadata?.().find(this.entityName);
    if (!this.#isBaseEntityTarget(meta)) {
      throw new Error(
        `chunkById requires a BaseEntity with a single "id" primary key on ${this.getEntityName()}.`,
      );
    }

    let lastId: string | undefined;
    let count = 0;

    do {
      const entities = await this.find<Hint, Fields, Excludes>(
        {
          $and: [
            where,
            ...(lastId !== undefined ? [{ id: { $gt: lastId } }] : []),
          ],
        } as unknown as FilterQuery<Entity>,
        {
          ...options,
          orderBy: {
            id: QueryOrder.ASC,
          } as unknown as QueryOrderMap<Entity>,
        } as any,
      );

      count = entities.length;
      if (count === 0) {
        break;
      }

      const nextId = (entities[count - 1] as { id?: unknown } | undefined)?.id;
      if (typeof nextId !== "string" || nextId.length === 0) {
        throw new Error(
          `chunkById requires a string "id" primary key on ${this.getEntityName()}.`,
        );
      }
      lastId = nextId;

      await callback(entities);
    } while (options.limit !== undefined && count === options.limit);

    return this;
  }
}
