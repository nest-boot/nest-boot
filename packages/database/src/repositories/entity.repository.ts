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
import DataLoader from "dataloader";

import { BaseEntity } from "../entities/base.entity.js";
import type { ChunkByIdOptions } from "../types/chunk-by-id-options.type.js";
import type { IdOrEntity } from "../types/id-or-entity.type.js";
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

  readonly #loaders = new WeakMap<
    EntityManager,
    Map<string, DataLoader<string, Loaded<Entity> | null>>
  >();

  #isBaseEntityTarget(meta: EntityMetadata<Entity> | undefined): boolean {
    return (
      typeof this.entityName === "function" &&
      (this.entityName === BaseEntity ||
        this.entityName.prototype instanceof BaseEntity) &&
      (!meta || (meta.primaryKeys.length === 1 && meta.primaryKeys[0] === "id"))
    );
  }

  #isIdentityMapHit(
    em: EntityManager,
    meta: EntityMetadata<Entity> | undefined,
    uow: ReturnType<EntityManager["getUnitOfWork"]> | undefined,
    entity: Entity | undefined,
    schemaOptions: object,
  ): entity is Entity {
    if (!entity) {
      return false;
    }
    const wrapped = wrap(entity, true) as {
      isInitialized?: () => boolean;
      __loadedProperties?: Set<string>;
    };
    if (!wrapped.isInitialized?.()) {
      return false;
    }
    if (uow?.getRemoveStack?.()?.has(entity)) {
      return false;
    }
    if (
      meta &&
      (
        em as unknown as {
          shouldRefresh?: (
            entityMeta: EntityMetadata<Entity>,
            target: Entity,
            options: object,
          ) => boolean;
        }
      ).shouldRefresh?.(meta, entity, schemaOptions)
    ) {
      return false;
    }
    if (
      meta?.relations?.some(
        (rel) => rel.eager && !wrapped.__loadedProperties?.has(rel.name),
      )
    ) {
      return false;
    }
    return true;
  }

  #getDataLoader(
    em: EntityManager,
    schema: string | undefined,
    meta: EntityMetadata<Entity> | undefined,
    disableIdentityMap: boolean,
  ): DataLoader<string, Loaded<Entity> | null> {
    const key = JSON.stringify([schema, disableIdentityMap]);
    let loaders = this.#loaders.get(em);
    const existing = loaders?.get(key);
    if (existing) {
      return existing;
    }
    if (!loaders) {
      loaders = new Map();
      this.#loaders.set(em, loaders);
    }

    const schemaOptions = schema !== undefined ? { schema } : {};
    const loader = new DataLoader<string, Loaded<Entity> | null>(
      async (ids: readonly string[]) => {
        const uow = disableIdentityMap ? undefined : em.getUnitOfWork();
        const entitiesById = new Map<string, Loaded<Entity>>();
        const idsToFetch: string[] = [];

        for (const id of ids) {
          const entity =
            schema !== undefined
              ? uow?.getById<Entity>(this.entityName, id as never, schema)
              : uow?.getById<Entity>(this.entityName, id as never);
          if (this.#isIdentityMapHit(em, meta, uow, entity, schemaOptions)) {
            entitiesById.set(id, entity as Loaded<Entity>);
          } else {
            idsToFetch.push(id);
          }
        }

        const uniqueIdsToFetch = [...new Set(idsToFetch)];
        if (uniqueIdsToFetch.length > 0) {
          const entitiesFromDb = await em.find(
            this.entityName,
            { id: { $in: uniqueIdsToFetch } } as unknown as FilterQuery<Entity>,
            {
              ...schemaOptions,
              limit: uniqueIdsToFetch.length,
              disableIdentityMap,
            },
          );
          const removeStack = uow?.getRemoveStack();
          for (const entity of entitiesFromDb) {
            if (removeStack?.has(entity)) {
              continue;
            }
            entitiesById.set(entity.id.toLowerCase(), entity);
          }
        }

        return ids.map((id) => entitiesById.get(id) ?? null);
      },
      { cache: false },
    );

    loaders.set(key, loader);
    return loader;
  }

  /**
   * Loads a single {@link BaseEntity} by its UUID `id` string or entity instance,
   * batching concurrent lookups per contextual `EntityManager` and `schema` via DataLoader.
   * @param idOrEntity - The UUID primary key string or entity instance to load.
   * @param options - Set disableIdentityMap to batch fresh, detached reads separately.
   * @returns The loaded entity or `null` if not found or if the input is not a valid UUID.
   */
  async load(
    idOrEntity: IdOrEntity<Entity>,
    options?: Pick<FindOneOrFailOptions<Entity>, "disableIdentityMap">,
  ): Promise<Loaded<Entity> | null> {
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
    const disableIdentityMap =
      options?.disableIdentityMap ??
      em.config?.get("disableIdentityMap") ??
      false;
    return await this.#getDataLoader(
      em,
      em.schema,
      meta,
      disableIdentityMap,
    ).load(id);
  }

  /**
   * Loads a single {@link BaseEntity} by its UUID `id` string or entity instance via {@link load},
   * throwing `NotFoundException` (or a custom error from `options.failHandler`) when missing.
   * @param idOrEntity - The UUID primary key string or entity instance to load.
   * @param options - Optional identity map and fail handler overrides.
   * @returns The loaded entity.
   * @throws {NotFoundException} When no matching entity is found and no custom `failHandler` is supplied.
   */
  async loadOrFail(
    idOrEntity: IdOrEntity<Entity>,
    options?: Pick<
      FindOneOrFailOptions<Entity>,
      "disableIdentityMap" | "failHandler"
    >,
  ): Promise<Loaded<Entity>> {
    const entity = await this.load(idOrEntity, options);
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
