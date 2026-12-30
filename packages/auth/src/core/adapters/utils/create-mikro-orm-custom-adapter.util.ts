/* eslint nest-boot/database-prefer-repository: "off" -- Better Auth supplies the model at runtime and its storage operations must use the active manager. */
import { type EntityManager, LockMode } from "@mikro-orm/core";
import { onFullTextCreate } from "@nest-boot/database";
import type {
  AdapterFactoryCustomizeAdapterCreator,
  Where,
} from "better-auth/adapters";

import { runAuthQuery } from "../../../common/utils/run-auth-query.util.js";
import { ACCOUNT_CREDENTIAL_FIELDS } from "../../constants/auth.constants.js";
import type { CreateCustomAdapterOptions } from "../interfaces/create-custom-adapter-options.interface.js";
import { convertWhereToMikroOrm } from "./convert-where-to-mikro-orm.util.js";
import { createEntityMetadataResolver } from "./create-entity-metadata-resolver.util.js";

/**
 * Returns factory for the MikroORM-backed Better Auth adapter.
 * @param options - Options used to construct the adapter.
 * @param options.beforeCreate - Optional provider checks before persistence.
 * @param options.defaultUserRole - Role assigned to newly created users.
 * @param options.em - Entity manager used by the adapter.
 * @param options.entities - Authentication entity classes.
 * @param options.inTransaction - Whether the adapter already runs inside a transaction.
 * @returns Factory for the MikroORM-backed Better Auth adapter.
 */
export function createMikroOrmCustomAdapter({
  beforeCreate,
  defaultUserRole,
  em,
  entities,
  inTransaction = false,
}: CreateCustomAdapterOptions): AdapterFactoryCustomizeAdapterCreator {
  return (context) => {
    const resolver = createEntityMetadataResolver(em, entities, context);
    const convertWhere = (model: string, where: Required<Where>[]) =>
      convertWhereToMikroOrm(
        where,
        (field) => resolver.getColumnName(model, field),
        (field) => resolver.getPropertyName(model, field),
      );

    // Better Auth needs full records, including credentials omitted by ordinary reads.
    const credentialOptions = (model: string) => {
      const name = context.getDefaultModelName(model);
      const fields =
        name === "account"
          ? ACCOUNT_CREDENTIAL_FIELDS
          : name === "session"
            ? ["token"]
            : undefined;
      // The model is resolved at runtime, so EntityClass<object> has no static populate paths.
      return fields ? { populate: fields as never } : {};
    };

    const findOneForUpdate = async (
      transactionalEntityManager: EntityManager,
      model: string,
      where: Required<Where>[],
    ) =>
      await transactionalEntityManager.findOne(
        resolver.getEntityClass(model),
        convertWhere(model, where),
        { ...credentialOptions(model), lockMode: LockMode.PESSIMISTIC_WRITE },
      );

    const runInTransaction = async <T>(
      em: EntityManager,
      callback: (transactionalEntityManager: EntityManager) => Promise<T>,
    ): Promise<T> => {
      if (inTransaction) {
        return await callback(em);
      }
      return await em.transactional(callback);
    };

    const runUnrestricted = async <T>(
      callback: (em: EntityManager) => Promise<T>,
    ): Promise<T> => await runAuthQuery(em, callback);

    const deleteMatching = (model: string, where: Required<Where>[]) =>
      runUnrestricted(
        async (em) =>
          // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Apply the adapter predicate atomically and return the affected row count.
          await em.nativeDelete(
            resolver.getEntityClass(model),
            convertWhere(model, where),
          ),
      );

    return {
      create: async ({ data, model }) =>
        await runUnrestricted(async (em) => {
          if (beforeCreate) {
            await beforeCreate(context.getDefaultModelName(model), data);
          }
          const entityClass = resolver.getEntityClass(model);
          const entityData = resolver.toEntityData(model, data);
          if (
            defaultUserRole &&
            entityClass === entities.user &&
            !("roles" in entityData)
          ) {
            entityData.roles = [defaultUserRole];
          }
          // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Better Auth selects the model at runtime on the active transaction manager.
          const repository = em.getRepository(entityClass);
          const entity = repository.create(entityData);
          await em.persist(entity).flush();
          return resolver.toAdapterRecord(model, entity) as any;
        }),
      update: async ({ model, where, update }) =>
        await runUnrestricted(async (em) => {
          const entity = await em.findOne(
            resolver.getEntityClass(model),
            convertWhere(model, where),
            credentialOptions(model),
          );

          if (!entity) {
            return null;
          }

          em.assign(
            entity,
            resolver.toEntityData(model, update as object) as any,
          );
          await em.flush();
          return resolver.toAdapterRecord(model, entity) as any;
        }),
      updateMany: async ({ model, where, update }) =>
        await runUnrestricted(async (em) => {
          const entity = resolver.getEntityClass(model);
          const data = resolver.toEntityData(model, update);
          if (
            entity === entities.user &&
            typeof data.name === "string" &&
            Object.hasOwn(
              em.getMetadata().get(entity).properties,
              "searchableName",
            )
          ) {
            // Native bulk updates bypass snapshot-dependent derived-property callbacks.
            data.searchableName = onFullTextCreate<{ name: string }>("name")({
              name: data.name,
            });
          }
          // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Better Auth needs the affected row count for a dynamic model filter.
          return await em.nativeUpdate(
            entity,
            convertWhere(model, where),
            data,
          );
        }),
      delete: async ({ model, where }) => {
        await deleteMatching(model, where);
      },
      deleteMany: async ({ model, where }) =>
        await deleteMatching(model, where),
      consumeOne: async ({ model, where }) =>
        await runUnrestricted(
          async (em) =>
            await runInTransaction(em, async (transactionalEntityManager) => {
              const entity = await findOneForUpdate(
                transactionalEntityManager,
                model,
                where,
              );

              if (!entity) {
                return null;
              }

              await transactionalEntityManager.remove(entity).flush();
              return resolver.toAdapterRecord(model, entity) as any;
            }),
        ),
      incrementOne: async ({ model, where, increment, set }) =>
        await runUnrestricted(
          async (em) =>
            await runInTransaction(em, async (transactionalEntityManager) => {
              const entity = await findOneForUpdate(
                transactionalEntityManager,
                model,
                where,
              );

              if (!entity) {
                return null;
              }

              const record = entity as Record<string, unknown>;
              const mappedIncrement = resolver.toEntityData(model, increment);
              const update = resolver.toEntityData(model, set ?? {});

              for (const [field, delta] of Object.entries(mappedIncrement)) {
                const current = record[field];

                if (typeof current !== "number" || typeof delta !== "number") {
                  throw new TypeError(
                    `Cannot increment non-numeric field "${field}" on model "${model}"`,
                  );
                }

                update[field] = current + delta;
              }

              transactionalEntityManager.assign(entity, update);
              await transactionalEntityManager.flush();
              return resolver.toAdapterRecord(model, entity) as any;
            }),
        ),
      findOne: async ({ model, where }) =>
        await runUnrestricted(async (em) => {
          const entity = await em.findOne(
            resolver.getEntityClass(model),
            convertWhere(model, where),
            credentialOptions(model),
          );

          return entity
            ? (resolver.toAdapterRecord(model, entity) as any)
            : null;
        }),
      findMany: async ({ model, where, limit, offset, sortBy }) =>
        await runUnrestricted(async (em) => {
          const result = await em.findAll(resolver.getEntityClass(model), {
            ...credentialOptions(model),
            ...(where ? { where: convertWhere(model, where) } : {}),
            limit,
            offset: offset ?? 0,
            ...(sortBy
              ? {
                  orderBy: {
                    [resolver.getPropertyName(model, sortBy.field)]:
                      sortBy.direction,
                  },
                }
              : {}),
          });

          const adapterRecords = result.map(
            (entity) => resolver.toAdapterRecord(model, entity) as any,
          );

          return adapterRecords.every(
            (adapterRecord, index) => adapterRecord === result[index],
          )
            ? result
            : adapterRecords;
        }),
      count: async ({ model, where }) =>
        await runUnrestricted(
          async (em) =>
            await em.count(
              resolver.getEntityClass(model),
              where ? convertWhere(model, where) : undefined,
            ),
        ),
    };
  };
}
