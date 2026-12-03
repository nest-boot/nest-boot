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
  type Primary,
  QueryOrder,
  type QueryOrderMap,
  Reference,
  wrap,
} from "@mikro-orm/core";
import { SqlEntityRepository } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";
import DataLoader from "dataloader";
import { isPlainObject, upperFirst } from "lodash-es";

import type { ChunkByIdOptions } from "../types/chunk-by-id-options.type.js";

/**
 * Generic custom MikroORM SQL repository with contextual DataLoader batching for
 * single-entity primary-key lookups and keyset-paginated chunk iteration.
 * @template Entity - The entity type managed by this repository.
 */
export class EntityRepository<
  Entity extends object,
> extends SqlEntityRepository<Entity> {
  readonly #findOneLoaders = new WeakMap<
    EntityManager,
    Map<string | undefined, DataLoader<Primary<Entity>, Loaded<Entity> | null>>
  >();

  #extractPrimaryKey(value: unknown, pkProp: string): unknown {
    if (value === null || value === undefined || typeof value !== "object") {
      return value;
    }
    const helper = wrap(value, true) as {
      getPrimaryKey?: () => unknown;
    };
    const pk = helper?.getPrimaryKey?.();
    if (pk !== undefined && pk !== null) {
      return pk;
    }
    if (pkProp in value) {
      return (value as Record<string, unknown>)[pkProp];
    }
    return undefined;
  }

  #getPrimaryKeyProperty(
    meta: EntityMetadata<Entity> | undefined,
    pkProp: string,
  ) {
    return (
      meta?.properties as
        | Record<
            string,
            | {
                type?: string;
                runtimeType?: string;
                collation?: string;
                columnTypes?: string[];
                customType?: {
                  name?: string;
                  convertToDatabaseValue?: (
                    value: unknown,
                    platform: unknown,
                    context?: object,
                  ) => unknown;
                  convertToJSValue?: (
                    value: unknown,
                    platform: unknown,
                    context?: object,
                  ) => unknown;
                };
              }
            | undefined
          >
        | undefined
    )?.[pkProp];
  }

  #isUuidProperty(meta: EntityMetadata<Entity> | undefined, pkProp: string) {
    const prop = this.#getPrimaryKeyProperty(meta, pkProp);
    return (
      prop?.type === "uuid" ||
      prop?.customType?.name === "UuidType" ||
      Boolean(prop?.columnTypes?.some((ct) => /^uuid$/i.test(ct)))
    );
  }

  #canBatchPrimaryKey(
    meta: EntityMetadata<Entity> | undefined,
    pkProp: string,
    id: unknown,
  ): boolean {
    const prop = this.#getPrimaryKeyProperty(meta, pkProp);
    if (!prop) {
      return true;
    }
    if (prop.collation || prop.columnTypes?.some((ct) => /citext/i.test(ct))) {
      return false;
    }
    if (
      this.#isUuidProperty(meta, pkProp) &&
      (typeof id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id,
        ))
    ) {
      return false;
    }
    return true;
  }

  #normalizePrimaryKey(
    em: EntityManager,
    meta: EntityMetadata<Entity> | undefined,
    pkProp: string,
    value: unknown,
  ): unknown {
    const prop = this.#getPrimaryKeyProperty(meta, pkProp);
    if (!prop) {
      return value;
    }
    if (typeof value === "string" && this.#isUuidProperty(meta, pkProp)) {
      return value.toLowerCase();
    }
    if (
      prop.customType?.convertToDatabaseValue &&
      prop.customType?.convertToJSValue
    ) {
      try {
        const platform = (
          em as { getPlatform?: () => unknown }
        ).getPlatform?.();
        const dbVal = prop.customType.convertToDatabaseValue(value, platform, {
          key: pkProp,
          mode: "query",
        });
        const jsVal = prop.customType.convertToJSValue(dbVal, platform, {
          key: pkProp,
          mode: "hydration",
        });
        if (
          typeof jsVal === "string" ||
          typeof jsVal === "number" ||
          typeof jsVal === "bigint"
        ) {
          return jsVal;
        }
      } catch {
        return value;
      }
      return value;
    }
    if (
      typeof value === "string" &&
      prop.runtimeType === "number" &&
      value.trim() !== ""
    ) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    if (
      (typeof value === "string" || typeof value === "number") &&
      prop.runtimeType === "bigint"
    ) {
      try {
        return BigInt(value);
      } catch {
        return value;
      }
    }
    return value;
  }

  #extractCursorKey(
    entity: unknown,
    pkProp: string,
  ): number | string | bigint | Date {
    const extractedId = this.#extractPrimaryKey(entity, pkProp);
    if (
      typeof extractedId === "string" ||
      typeof extractedId === "number" ||
      typeof extractedId === "bigint" ||
      (extractedId instanceof Date && !Number.isNaN(extractedId.getTime()))
    ) {
      return extractedId;
    }
    throw new Error(
      `chunkById requires a comparable scalar primary key ("${pkProp}") on ${this.getEntityName()}.`,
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

  #getFindOneLoader(
    em: EntityManager,
    schema: string | undefined,
    pkProp: string,
    meta: EntityMetadata<Entity> | undefined,
  ): DataLoader<Primary<Entity>, Loaded<Entity> | null> {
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
    const loader = new DataLoader<Primary<Entity>, Loaded<Entity> | null>(
      async (ids: readonly Primary<Entity>[]) => {
        await (
          em as {
            tryFlush?: (entityName: unknown, options: object) => Promise<void>;
          }
        ).tryFlush?.(this.entityName, schemaOptions);

        const uow = em.getUnitOfWork?.();
        const entitiesById = new Map<unknown, Loaded<Entity>>();
        const idsToFetch: Primary<Entity>[] = [];

        for (const id of ids) {
          const entity =
            schema !== undefined
              ? uow?.getById<Entity>(this.entityName, id, schema)
              : uow?.getById<Entity>(this.entityName, id);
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
            { [pkProp]: { $in: uniqueIdsToFetch } } as FilterQuery<Entity>,
            { ...schemaOptions, limit: uniqueIdsToFetch.length },
          );
          for (const entity of entitiesFromDb) {
            const pk = this.#normalizePrimaryKey(
              em,
              meta,
              pkProp,
              this.#extractPrimaryKey(entity, pkProp),
            );
            entitiesById.set(pk, entity);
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
   * When `options` is omitted and `where` is a single primary key, entity instance,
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
      !isPlainObject(where) &&
      !Array.isArray(where)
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
      if (!meta || meta.primaryKeys.length === 1) {
        const pkProp = meta?.primaryKeys[0] ?? "id";
        let id: unknown;

        if (Reference.isReference(where)) {
          id = this.#extractPrimaryKey(where.unwrap(), pkProp);
        } else if (
          typeof where === "object" &&
          !(where instanceof Date) &&
          !ArrayBuffer.isView(where) &&
          !(where instanceof RegExp)
        ) {
          id = this.#extractPrimaryKey(where, pkProp);
        } else if (typeof where !== "object") {
          id = where;
        }

        if (
          this.#canBatchPrimaryKey(meta, pkProp, id) &&
          (typeof id === "string" ||
            typeof id === "number" ||
            typeof id === "bigint")
        ) {
          const normalizedId = this.#normalizePrimaryKey(em, meta, pkProp, id);
          if (
            typeof normalizedId === "string" ||
            typeof normalizedId === "number" ||
            typeof normalizedId === "bigint"
          ) {
            const schema = (em as { schema?: string }).schema;
            return (await this.#getFindOneLoader(em, schema, pkProp, meta).load(
              normalizedId as Primary<Entity>,
            )) as Loaded<Entity, Hint, Fields, Excludes> | null;
          }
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
   * Iterates over entities in ascending primary-key chunks for batch processing.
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
    if (meta && meta.primaryKeys.length !== 1) {
      throw new Error(
        `chunkById requires a single primary key on ${this.getEntityName()}.`,
      );
    }
    const pkProp = meta?.primaryKeys[0] ?? "id";
    let lastId: number | string | bigint | Date | undefined;
    let count = 0;

    do {
      const entities = await this.find<Hint, Fields, Excludes>(
        {
          $and: [
            where,
            ...(typeof lastId !== "undefined"
              ? [{ [pkProp]: { $gt: lastId } }]
              : []),
          ],
        } as unknown as FilterQuery<Entity>,
        {
          ...options,
          orderBy: {
            [pkProp]: QueryOrder.ASC,
          } as unknown as QueryOrderMap<Entity>,
        } as any,
      );

      count = entities.length;
      if (count === 0) {
        break;
      }

      lastId = this.#extractCursorKey(entities[count - 1], pkProp);

      await callback(entities);
    } while (options.limit !== undefined && count === options.limit);

    return this;
  }
}
