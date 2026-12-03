/* eslint-disable @typescript-eslint/no-generated-empty-object-type -- MikroORM QueryOrderMap resolves its fields only after the entity generic is supplied. */
import {
  type EntityManager,
  type EntityMetadata,
  type FilterQuery,
  type FindOneOptions,
  type FindOneOrFailOptions,
  type IndexFilterQuery,
  type Loaded,
  type PopulatePath,
  QueryOrder,
  type QueryOrderMap,
  Reference,
  wrap,
} from "@mikro-orm/core";
import { SqlEntityRepository } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";
import DataLoader from "dataloader";
import { upperFirst } from "lodash-es";

import { BaseEntity } from "../entities/base.entity.js";
import type { ChunkByIdOptions } from "../types/chunk-by-id-options.type.js";

/**
 * Generic custom MikroORM SQL repository for {@link BaseEntity} subclasses with
 * contextual DataLoader batching for UUID `id` lookups and keyset-paginated chunk iteration.
 * @template Entity - The `BaseEntity` subclass managed by this repository.
 */
export class EntityRepository<
  Entity extends BaseEntity = BaseEntity,
> extends SqlEntityRepository<Entity> {
  static readonly #uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  readonly #findOneLoaders = new WeakMap<
    EntityManager,
    Map<string | undefined, DataLoader<string, Loaded<Entity> | null>>
  >();

  #isBaseEntityTarget(meta: EntityMetadata<Entity> | undefined): boolean {
    return (
      typeof this.entityName === "function" &&
      (this.entityName === BaseEntity ||
        this.entityName.prototype instanceof BaseEntity) &&
      (!meta || (meta.primaryKeys.length === 1 && meta.primaryKeys[0] === "id"))
    );
  }

  #extractUuidId(where: unknown): string | undefined {
    let rawId: unknown;
    if (typeof where === "string") {
      rawId = where;
    } else if (Reference.isReference(where)) {
      const unwrapped = where.unwrap();
      rawId =
        (
          wrap(unwrapped, true) as { getPrimaryKey?: () => unknown }
        )?.getPrimaryKey?.() ?? (unwrapped as Partial<BaseEntity>).id;
    } else if (where instanceof BaseEntity) {
      rawId =
        (
          wrap(where, true) as { getPrimaryKey?: () => unknown }
        )?.getPrimaryKey?.() ?? where.id;
    }

    if (
      typeof rawId === "string" &&
      EntityRepository.#uuidPattern.test(rawId)
    ) {
      return rawId.toLowerCase();
    }

    return undefined;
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

  #getFindOneLoader(
    em: EntityManager,
    schema: string | undefined,
    meta: EntityMetadata<Entity> | undefined,
  ): DataLoader<string, Loaded<Entity> | null> {
    let loadersBySchema = this.#findOneLoaders.get(em);
    const existing = loadersBySchema?.get(schema);
    if (existing) {
      return existing;
    }
    if (!loadersBySchema) {
      loadersBySchema = new Map();
      this.#findOneLoaders.set(em, loadersBySchema);
    }

    const schemaOptions = schema !== undefined ? { schema } : {};
    const loader = new DataLoader<string, Loaded<Entity> | null>(
      async (ids: readonly string[]) => {
        await (
          em as {
            tryFlush?: (entityName: unknown, options: object) => Promise<void>;
          }
        ).tryFlush?.(this.entityName, schemaOptions);

        const uow = em.getUnitOfWork?.();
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
            { ...schemaOptions, limit: uniqueIdsToFetch.length },
          );
          for (const entity of entitiesFromDb) {
            entitiesById.set(entity.id.toLowerCase(), entity);
          }
        }

        return ids.map((id) => entitiesById.get(id) ?? null);
      },
      { cache: false },
    );

    loadersBySchema.set(schema, loader);
    return loader;
  }

  /**
   * Finds the first entity matching `where`.
   *
   * When `options` is omitted and `where` is a UUID `id`, `BaseEntity` instance,
   * or `Ref<Entity>`, lookups are batched per contextual `EntityManager` via DataLoader.
   * @param where - Primary key, entity/reference instance, or filter query.
   * @param options - Optional MikroORM find-one options.
   * @returns The found entity or `null`.
   */
  override findOne<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
    Using extends string = never,
  >(
    where: [Using] extends [never]
      ? FilterQuery<Entity>
      : IndexFilterQuery<Entity, Using>,
    options?: FindOneOptions<Entity, Hint, Fields, Excludes> & {
      using?: Using | Using[];
    },
  ): Promise<Loaded<Entity, Hint, Fields, Excludes> | null>;
  override findOne<
    Hint extends string = never,
    Fields extends string = never,
    Excludes extends string = never,
  >(
    where: Reference<Entity>,
    options?: FindOneOptions<Entity, Hint, Fields, Excludes>,
  ): Promise<Loaded<Entity, Hint, Fields, Excludes> | null>;
  override async findOne<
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
    options?: FindOneOptions<Entity, Hint, Fields, Excludes> & {
      using?: Using | Using[];
    },
  ): Promise<Loaded<Entity, Hint, Fields, Excludes> | null> {
    if (
      options === undefined &&
      where !== null &&
      where !== undefined &&
      typeof this.entityName === "function" &&
      (this.entityName === BaseEntity ||
        this.entityName.prototype instanceof BaseEntity)
    ) {
      const rootEm = this.getEntityManager();
      if (
        (
          rootEm as { config?: { get?: (key: string) => unknown } }
        ).config?.get?.("disableIdentityMap")
      ) {
        return await super.findOne(where as FilterQuery<Entity>, options);
      }
      const em = rootEm.getContext?.() ?? rootEm;
      if (
        (em as { config?: { get?: (key: string) => unknown } }).config?.get?.(
          "disableIdentityMap",
        )
      ) {
        return await super.findOne(where as FilterQuery<Entity>, options);
      }
      const meta = em.getMetadata?.().find(this.entityName);
      if (this.#isBaseEntityTarget(meta)) {
        const id = this.#extractUuidId(where);
        if (id !== undefined) {
          const schema = (em as { schema?: string }).schema;
          return (await this.#getFindOneLoader(em, schema, meta).load(
            id,
          )) as Loaded<Entity, Hint, Fields, Excludes> | null;
        }
      }
    }

    return await super.findOne(where as FilterQuery<Entity>, options);
  }

  /**
   * Finds the first entity matching `where`, throwing `NotFoundException` if none exists.
   * @param where - Primary key, entity/reference instance, or filter query.
   * @param options - Optional MikroORM find-one-or-fail options.
   * @returns The found entity.
   * @throws {NotFoundException} When no matching entity is found.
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
    if (options === undefined) {
      const entity = await this.findOne(where as FilterQuery<Entity>);
      if (entity === null) {
        throw new NotFoundException(
          `${upperFirst(this.getEntityName())} not found`,
        );
      }
      return entity as Loaded<Entity, Hint, Fields, Excludes>;
    }

    const defaultFailHandler = () =>
      new NotFoundException(`${upperFirst(this.getEntityName())} not found`);

    return await super.findOneOrFail(where as FilterQuery<Entity>, {
      ...options,
      failHandler: options.failHandler ?? defaultFailHandler,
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
