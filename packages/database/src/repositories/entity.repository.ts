/* eslint-disable @typescript-eslint/no-generated-empty-object-type -- MikroORM QueryOrderMap resolves its fields only after the entity generic is supplied. */
import {
  type Dictionary,
  type EntityClass,
  type EntityKey,
  type EntityManager,
  type EntityMetadata,
  type EntityProperty,
  type FilterQuery,
  type FindOneOrFailOptions,
  type FindOptions,
  type FromEntityType,
  type IndexFilterQuery,
  type Loaded,
  type PopulatePath,
  QueryOrder,
  type QueryOrderMap,
  type Reference,
  ReferenceKind,
  Utils,
} from "@mikro-orm/core";
import { type SqlEntityManager, SqlEntityRepository } from "@mikro-orm/sql";

import { BaseEntity } from "../entities/base.entity.js";
import type { ChunkByIdOptions } from "../types/chunk-by-id-options.type.js";
import type { IdOrEntity } from "../types/id-or-entity.type.js";
import type { LoadablePropertyKey } from "../types/loadable-property-key.type.js";
import type { LoadableScalar } from "../types/loadable-scalar.type.js";
import type { RepositoryBatch } from "../types/repository-batch.type.js";
import { createRepositoryLoader } from "../utils/create-repository-loader.util.js";
import { getManagedRepository } from "../utils/get-managed-repository.util.js";
import { isUuidProperty } from "../utils/is-uuid-property.util.js";
import { normalizeUuid } from "../utils/normalize-uuid.util.js";
import { resolveFailHandler } from "../utils/resolve-fail-handler.util.js";

type LoadOptions<Entity extends BaseEntity> = Pick<
  FindOptions<Entity>,
  "disableIdentityMap" | "refresh"
>;

type LookupValue<
  Entity extends BaseEntity,
  Key extends LoadablePropertyKey<Entity>,
> = Key extends "id" ? string : NonNullable<FromEntityType<Entity>[Key]>;

/**
 * Uses timestamps to group equivalent Date instances.
 * @param value - Scalar to index.
 * @returns A key comparable by value.
 */
function lookupKey(value: LoadableScalar) {
  return value instanceof Date ? value.getTime() : value;
}

/**
 * Generic custom MikroORM SQL repository for {@link BaseEntity} subclasses with
 * contextual DataLoader batching for scalar field lookups and keyset-paginated chunk iteration.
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

  #isBaseEntityTarget(meta: EntityMetadata<Entity> | undefined): boolean {
    return (
      typeof this.entityName === "function" &&
      (this.entityName === BaseEntity ||
        this.entityName.prototype instanceof BaseEntity) &&
      (!meta || (meta.primaryKeys.length === 1 && meta.primaryKeys[0] === "id"))
    );
  }

  /**
   * Creates a per-repository loader that batches concurrent reads without caching results.
   * Store it once on the repository. Each call resolves the current manager and session.
   * @template Key - Non-null lookup key.
   * @template Value - Result for one key.
   * @param batch - Query with the captured schema and return one value per key in input order, including duplicates.
   * @returns A function that queues a single key.
   */
  protected createLoader<Key, Value>(
    batch: RepositoryBatch<Key, Value>,
  ): (key: Key) => Promise<Value> {
    const load = createRepositoryLoader(batch);
    return (key) => {
      const em = this.em.getContext();
      return load(em, key, em.getMetadata().find(this.entityName)?.schema);
    };
  }

  readonly #propertyLoaders = new Map<
    string,
    (value: LoadableScalar) => Promise<Loaded<Entity> | null>
  >();

  #createPropertyLoader(property: string, options: LoadOptions<Entity>) {
    return this.createLoader<LoadableScalar, Loaded<Entity> | null>(
      async (em, values, schema) => {
        const prop = em.getMetadata().find(this.entityName)?.properties?.[
          property as EntityKey<Entity>
        ];
        const unique = new Map(
          values.map((value) => [lookupKey(value), value]),
        );
        const rows = await this.#findBy(
          em,
          property,
          [...unique.values()],
          schema,
          options,
        );
        const removed = em.getUnitOfWork().getRemoveStack();
        const entities = new Map<
          ReturnType<typeof lookupKey>,
          Loaded<Entity>
        >();
        for (const row of rows) {
          if (removed.has(row)) {
            continue;
          }
          const value = Reflect.get(row, property) as LoadableScalar;
          entities.set(lookupKey(normalizeUuid(value, prop) ?? value), row);
        }
        return values.map((value) => entities.get(lookupKey(value)) ?? null);
      },
    );
  }

  #isUnique(em: SqlEntityManager, property: string) {
    if (property === "id") {
      return true;
    }
    const meta = em.getMetadata().get(this.entityName);
    if (meta.properties[property as EntityKey<Entity>].unique) {
      return true;
    }
    // Only plain single-field constraints guarantee uniqueness for every lookup.
    return meta.uniques.some((index) => {
      const fields = Utils.asArray(index.properties);
      return (
        fields.length === 1 &&
        fields[0] === property &&
        Object.keys(index).every(
          (key) => key === "properties" || key === "name",
        )
      );
    });
  }

  async #findBy(
    em: SqlEntityManager,
    property: string,
    values: LoadableScalar[],
    schema: string | undefined,
    loadOptions: LoadOptions<Entity>,
  ) {
    const where = { [property]: { $in: values } };
    const options = {
      ...loadOptions,
      filters: false,
      ...(schema !== undefined ? { schema } : {}),
      ...(property !== "id" ? { populate: [property as never] } : {}),
    };
    if (this.#isUnique(em, property)) {
      return await em.find(this.entityName, where as FilterQuery<Entity>, {
        ...options,
        limit: values.length,
      });
    }

    if (values.length === 1) {
      return await em.find(this.entityName, where as FilterQuery<Entity>, {
        ...options,
        orderBy: { id: QueryOrder.ASC } as QueryOrderMap<Entity>,
        limit: 1,
      });
    }

    // Rank visible IDs before hydration so eager joins cannot truncate groups.
    const ids = em
      .createQueryBuilder<Dictionary>(this.entityName as EntityClass<Entity>)
      .withSchema(schema)
      .select("id")
      .distinctOn(property)
      .where(where)
      .orderBy({ [property]: QueryOrder.ASC, id: QueryOrder.ASC })
      .limit(values.length);
    return await em.find(
      this.entityName,
      { id: { $in: ids } } as FilterQuery<Entity>,
      options,
    );
  }

  #primaryKey(input: IdOrEntity<Entity>): string {
    if (typeof input === "object" && input !== null) {
      this.validateRepositoryType(input, "load");
      return input.id;
    }
    return input;
  }

  /**
   * Loads an entity by string ID or entity instance using the same batch as `loadBy("id", id)`.
   * Built-in loaders disable MikroORM filters and retain database row policies.
   * Standard UUIDs share a case-insensitive key. Other UUID spellings are queried individually.
   * @param idOrEntity - String ID or entity instance.
   * @param options - Read detached entities or refresh managed ones. Only matching options share a batch.
   * @returns The entity or null for missing or non-string IDs.
   */
  async load(
    idOrEntity: IdOrEntity<Entity>,
    options?: LoadOptions<Entity>,
  ): Promise<Loaded<Entity> | null> {
    return await this.loadBy("id", this.#primaryKey(idOrEntity), options);
  }

  /**
   * Loads an entity by string ID or entity instance, failing if missing.
   * @param idOrEntity - String ID or entity instance.
   * @param options - Identity map options and optional failure handler.
   * @returns The loaded entity.
   * @throws {NotFoundException} When the entity is missing and no custom handler is configured.
   */
  async loadOrFail(
    idOrEntity: IdOrEntity<Entity>,
    options?: LoadOptions<Entity> &
      Pick<FindOneOrFailOptions<Entity>, "failHandler">,
  ): Promise<Loaded<Entity>> {
    return await this.loadByOrFail("id", this.#primaryKey(idOrEntity), options);
  }

  /**
   * Batches scalar lookups without MikroORM filters, taking the lowest ID visible under RLS.
   * @template Key - Entity property name.
   * @param property - Mapped scalar field.
   * @param value - Non-null value of the selected field.
   * @param options - Read detached entities or refresh managed ones. Only matching options share a batch.
   * @returns The matching entity or null.
   */
  async loadBy<Key extends LoadablePropertyKey<Entity>>(
    property: Key,
    value: LookupValue<Entity, Key>,
    options?: LoadOptions<Entity>,
  ): Promise<Loaded<Entity> | null> {
    const em = this.em.getContext();
    const meta = em.getMetadata().find(this.entityName);
    if (!this.#isBaseEntityTarget(meta)) {
      throw new Error(
        `load requires a BaseEntity with a single "id" primary key on ${this.getEntityName()}.`,
      );
    }
    const fields: Record<string, EntityProperty> | undefined = meta?.properties;
    const prop = fields?.[property];
    const key: unknown = value;
    if (property === "id") {
      if (typeof key !== "string") {
        return null;
      }
    } else if (prop?.kind !== ReferenceKind.SCALAR) {
      throw new TypeError(
        `loadBy requires a mapped scalar property "${property}" on ${this.getEntityName()}.`,
      );
    }

    if (
      key == null ||
      (typeof key === "number" && !Number.isFinite(key)) ||
      (key instanceof Date && Number.isNaN(key.getTime()))
    ) {
      return null;
    }
    if (
      typeof key !== "string" &&
      typeof key !== "number" &&
      typeof key !== "bigint" &&
      typeof key !== "boolean" &&
      !(key instanceof Date)
    ) {
      throw new TypeError(
        `loadBy requires a scalar or Date value for "${property}".`,
      );
    }

    const disableIdentityMap =
      options?.disableIdentityMap ??
      em.config.get("disableIdentityMap") ??
      false;
    const refresh = options?.refresh ?? false;
    const uuid = normalizeUuid(key, prop);
    if (uuid === undefined && isUuidProperty(prop)) {
      // PostgreSQL can match alternate spellings that cannot key a batch result.
      const [row] = await this.#findBy(em, property, [key], em.schema, {
        disableIdentityMap,
        refresh,
      });
      return row && !em.getUnitOfWork().getRemoveStack().has(row) ? row : null;
    }

    const batchKey = [property, disableIdentityMap, refresh].join(":");
    let load = this.#propertyLoaders.get(batchKey);
    if (!load) {
      load = this.#createPropertyLoader(property, {
        disableIdentityMap,
        refresh,
      });
      this.#propertyLoaders.set(batchKey, load);
    }
    return await load(uuid ?? key);
  }

  /**
   * Loads the lowest visible ID matching a scalar field, failing if missing.
   * @template Key - Entity property name.
   * @param property - Mapped scalar field.
   * @param value - Non-null value of the selected field.
   * @param options - Identity map options and optional failure handler.
   * @returns The matching entity.
   * @throws {NotFoundException} When no entity matches and no custom handler is configured.
   */
  async loadByOrFail<Key extends LoadablePropertyKey<Entity>>(
    property: Key,
    value: LookupValue<Entity, Key>,
    options?: LoadOptions<Entity> &
      Pick<FindOneOrFailOptions<Entity>, "failHandler">,
  ): Promise<Loaded<Entity>> {
    const entity = await this.loadBy(property, value, options);
    if (entity === null) {
      const root = this.em;
      const fail = resolveFailHandler<Entity>(
        root,
        root.getContext(),
        options?.failHandler,
      );
      const where = property === "id" ? value : { [property]: value };
      throw fail(this.getEntityName(), where as FilterQuery<Entity>);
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
    const rootEm = this.em;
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
    const rootEm = this.em;
    const em = rootEm.getContext?.() ?? rootEm;
    const meta = em.getMetadata?.().find(this.entityName);
    if (!this.#isBaseEntityTarget(meta)) {
      throw new Error(
        `chunkById requires a BaseEntity with a single "id" primary key on ${this.getEntityName()}.`,
      );
    }

    let lastId: string | undefined;
    let count: number;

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
      if (typeof nextId !== "string") {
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
