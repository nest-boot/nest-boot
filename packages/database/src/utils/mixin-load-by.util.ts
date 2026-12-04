import {
  type EntityManager,
  type FindOneOrFailOptions,
  type Loaded,
} from "@mikro-orm/core";
import { type Type } from "@nestjs/common";
import DataLoader from "dataloader";
import { upperFirst } from "lodash-es";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import type { LoadablePropertyKey } from "../types/loadable-property-key.type.js";
import type { WithLoadBy } from "../types/with-load-by.type.js";
import { resolveFailHandler } from "./resolve-fail-handler.util.js";

type LoadableScalar = string | number | bigint | boolean | Date;

type InferRepositoryEntity<TBase extends Type<EntityRepository<any>>> = Exclude<
  Parameters<InstanceType<TBase>["load"]>[0],
  string
>;

const mixinCache = new WeakMap<
  Type<EntityRepository<any>>,
  Map<string, Type<object>>
>();

/**
 * Augments an {@link EntityRepository} subclass with batched `loadBy{Property}` and
 * `loadBy{Property}OrFail` methods backed by a contextual DataLoader.
 * @param base - Repository class extending `EntityRepository` to augment.
 * @param property - Scalar non-`id` entity property name to index for batched loading.
 * @returns A repository class extending `base` with `loadBy{Property}` and `loadBy{Property}OrFail`.
 * @throws {TypeError} When `base` does not extend `EntityRepository`, `property` is invalid/`"id"`, or the method already exists on `base`.
 */
export function mixinLoadBy<
  TBase extends Type<EntityRepository<any>>,
  const Key extends LoadablePropertyKey<InferRepositoryEntity<TBase>>,
>(
  base: TBase,
  property: Key,
): new (
  ...args: ConstructorParameters<TBase>
) => InstanceType<TBase> & WithLoadBy<InferRepositoryEntity<TBase>, Key> {
  if (
    typeof base !== "function" ||
    (base !== EntityRepository && !(base.prototype instanceof EntityRepository))
  ) {
    throw new TypeError(
      "mixinLoadBy requires a base class extending EntityRepository.",
    );
  }
  if (
    typeof property !== "string" ||
    property.trim().length === 0 ||
    property !== property.trim() ||
    property === "constructor" ||
    property === "prototype" ||
    property === "__proto__"
  ) {
    throw new TypeError("mixinLoadBy requires a valid property name.");
  }
  if (property === "id") {
    throw new TypeError(
      'mixinLoadBy does not accept "id"; use EntityRepository.load() and loadOrFail() instead.',
    );
  }

  let cachedByProperty = mixinCache.get(base);
  const existing = cachedByProperty?.get(property);
  if (existing) {
    return existing as new (
      ...args: ConstructorParameters<TBase>
    ) => InstanceType<TBase> & WithLoadBy<InferRepositoryEntity<TBase>, Key>;
  }

  const capitalized = upperFirst(property);
  const loadMethod = `loadBy${capitalized}`;
  const loadOrFailMethod = `loadBy${capitalized}OrFail`;

  if (loadMethod in base.prototype || loadOrFailMethod in base.prototype) {
    throw new TypeError(
      `mixinLoadBy cannot overwrite existing repository method "${loadMethod in base.prototype ? loadMethod : loadOrFailMethod}".`,
    );
  }

  const toLookupKey = (
    value: LoadableScalar,
  ): string | number | bigint | boolean =>
    value instanceof Date ? value.getTime() : value;

  class RepositoryWithLoadBy extends (base as Type<EntityRepository>) {
    readonly #loaders = new WeakMap<
      EntityManager,
      Map<
        string | undefined,
        DataLoader<LoadableScalar, Loaded<BaseEntity> | null>
      >
    >();

    #getLoader(
      em: EntityManager,
      schema: string | undefined,
    ): DataLoader<LoadableScalar, Loaded<BaseEntity> | null> {
      let loadersBySchema = this.#loaders.get(em);
      const cachedLoader = loadersBySchema?.get(schema);
      if (cachedLoader) {
        return cachedLoader;
      }
      if (!loadersBySchema) {
        loadersBySchema = new Map();
        this.#loaders.set(em, loadersBySchema);
      }

      const schemaOptions = schema !== undefined ? { schema } : {};
      const loader = new DataLoader<LoadableScalar, Loaded<BaseEntity> | null>(
        async (values: readonly LoadableScalar[]) => {
          const uniqueByKey = new Map<
            string | number | bigint | boolean,
            LoadableScalar
          >();
          for (const val of values) {
            const key = toLookupKey(val);
            if (!uniqueByKey.has(key)) {
              uniqueByKey.set(key, val);
            }
          }

          const uniqueValues = [...uniqueByKey.values()];
          const entitiesByKey = new Map<
            string | number | bigint | boolean,
            Loaded<BaseEntity>
          >();

          if (uniqueValues.length > 0) {
            const entitiesFromDb = await em.find(
              this.entityName,
              {
                [property]: { $in: uniqueValues },
              },
              {
                ...schemaOptions,
                populate: [property as never],
              },
            );
            const removeStack = em.getUnitOfWork?.()?.getRemoveStack?.();
            for (const entity of entitiesFromDb) {
              if (removeStack?.has(entity)) {
                continue;
              }
              const rawPropValue = (
                entity as unknown as Record<string, unknown>
              )[property];
              if (
                typeof rawPropValue === "string" ||
                typeof rawPropValue === "number" ||
                typeof rawPropValue === "bigint" ||
                typeof rawPropValue === "boolean" ||
                rawPropValue instanceof Date
              ) {
                const key = toLookupKey(rawPropValue);
                const previous = entitiesByKey.get(key);
                if (previous && previous !== entity) {
                  throw new Error(
                    `${loadMethod} expected at most one ${this.getEntityName()} per "${property}" value, but found multiple records.`,
                  );
                }
                entitiesByKey.set(key, entity);
              }
            }
          }

          return values.map(
            (val) => entitiesByKey.get(toLookupKey(val)) ?? null,
          );
        },
        { cache: false },
      );

      loadersBySchema.set(schema, loader);
      return loader;
    }

    async [loadMethod](value: unknown): Promise<Loaded<BaseEntity> | null> {
      const rootEm = this.getEntityManager();
      const em = rootEm.getContext?.() ?? rootEm;
      const meta = em.getMetadata?.().find(this.entityName);
      if (
        typeof this.entityName !== "function" ||
        (this.entityName !== BaseEntity &&
          !(this.entityName.prototype instanceof BaseEntity)) ||
        (meta &&
          (meta.primaryKeys.length !== 1 || meta.primaryKeys[0] !== "id"))
      ) {
        throw new Error(
          `${loadMethod} requires a BaseEntity with a single "id" primary key on ${this.getEntityName()}.`,
        );
      }
      if (meta?.properties && !Object.hasOwn(meta.properties, property)) {
        throw new Error(
          `${loadMethod} requires a mapped property "${property}" on ${this.getEntityName()}.`,
        );
      }

      if (value === null || value === undefined) {
        return null;
      }
      if (typeof value === "number" && !Number.isFinite(value)) {
        return null;
      }
      if (value instanceof Date && Number.isNaN(value.getTime())) {
        return null;
      }
      if (
        typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "bigint" &&
        typeof value !== "boolean" &&
        !(value instanceof Date)
      ) {
        throw new TypeError(
          `${loadMethod} requires a scalar or Date value for "${property}".`,
        );
      }

      if (
        (
          rootEm as { config?: { get?: (key: string) => unknown } }
        ).config?.get?.("disableIdentityMap") ||
        (em as { config?: { get?: (key: string) => unknown } }).config?.get?.(
          "disableIdentityMap",
        )
      ) {
        return await this.findOne(
          {
            [property]: value,
          },
          {
            populate: [property as never],
          },
        );
      }

      const schema = (em as { schema?: string }).schema;
      return await this.#getLoader(em, schema).load(value);
    }

    async [loadOrFailMethod](
      value: unknown,
      options?: Pick<FindOneOrFailOptions<BaseEntity>, "failHandler">,
    ): Promise<Loaded<BaseEntity>> {
      const entity = await (
        this as unknown as Record<
          string,
          (v: unknown) => Promise<Loaded<BaseEntity> | null>
        >
      )[loadMethod](value);
      if (entity === null) {
        const rootEm = this.getEntityManager();
        const em = rootEm.getContext?.() ?? rootEm;
        const failHandler = resolveFailHandler(
          rootEm,
          em,
          options?.failHandler,
        );
        throw failHandler(this.getEntityName(), { [property]: value });
      }
      return entity;
    }
  }

  Object.defineProperty(RepositoryWithLoadBy, "name", {
    value: `${base.name}WithLoadBy${capitalized}`,
  });

  if (!cachedByProperty) {
    cachedByProperty = new Map();
    mixinCache.set(base, cachedByProperty);
  }
  cachedByProperty.set(property, RepositoryWithLoadBy);

  return RepositoryWithLoadBy as unknown as new (
    ...args: ConstructorParameters<TBase>
  ) => InstanceType<TBase> & WithLoadBy<InferRepositoryEntity<TBase>, Key>;
}
