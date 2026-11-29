import {
  DeadlockException,
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import { AuthContext, authorize } from "@nest-boot/auth";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";

import type {
  CreateCustomFieldDefinitionInput,
  SetCustomFieldsInput,
  UpdateCustomFieldDefinitionInput,
} from "./custom-field.dto.js";
import {
  CUSTOM_FIELD_ENTITIES,
  type CustomFieldOwner,
  type CustomFieldRegistration,
} from "./custom-field.registry.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { CustomFieldDeletion } from "./entities/custom-field-deletion.entity.js";
import { CustomFieldReference } from "./entities/custom-field-reference.entity.js";
import {
  changesSchema,
  type CustomFieldChange,
  fieldKey,
  parseValidations,
  validateValue,
} from "./validation.js";

const describe = (owner: CustomFieldOwner, d: CustomFieldDefinition) => ({
  definitionId: d.id,
  key: d.key,
  type: d.type,
  value: owner.customFields?.[d.id] ?? null,
  definition: d,
});
const fieldsSchema = z.strictObject({
  key: fieldKey,
  name: z.string().trim().min(1).max(240),
  description: z.string().max(4096).nullish(),
  position: z.string().max(256).nullish(),
});
/**
 * @param schema - Schema for the supplied public input.
 * @param value - Submitted input.
 * @returns Validated data or a client-facing validation error.
 */
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues.map((i) => i.message).join(", "),
    );
  }
  return result.data;
}

@Injectable()
export class CustomFieldService {
  constructor(
    private readonly em: EntityManager,
    private readonly authContext: AuthContext,
    @Inject(CUSTOM_FIELD_ENTITIES)
    private readonly entities: ReadonlyMap<string, CustomFieldRegistration>,
  ) {}
  private get workspace() {
    const workspace = this.authContext.authWorkspace;
    if (!workspace) {
      throw new ForbiddenException("Select a workspace");
    }
    return workspace;
  }
  private registration(type: string) {
    const registered = this.entities.get(type);
    if (!registered) {
      throw new BadRequestException("Unknown custom field entity type");
    }
    return registered;
  }
  async definitions(entityType: string) {
    authorize("read", this.registration(entityType).entity);
    return await this.em.find(
      CustomFieldDefinition,
      { workspace: this.workspace.id, entityType },
      { orderBy: { position: "asc", id: "asc" } },
    );
  }
  async definition(id: string, em = this.em, lock = false) {
    const d = await em.findOne(
      CustomFieldDefinition,
      { workspace: this.workspace.id, id: parse(z.uuid(), id) },
      lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {},
    );
    if (d) {
      authorize("read", this.registration(d.entityType).entity);
    }
    return d;
  }
  async createDefinition({
    entityType,
    type,
    key,
    name,
    description,
    position,
    validations,
  }: CreateCustomFieldDefinitionInput) {
    authorize("update", this.workspace);
    this.registration(entityType);
    const d = this.em.create(CustomFieldDefinition, {
      ...parse(fieldsSchema, { key, name, description, position }),
      type,
      entityType,
      workspace: this.workspace,
      validations: parseValidations(type, validations ?? {}, [
        ...this.entities.keys(),
      ]),
    });
    await this.saveDefinition(this.em, d);
    return d;
  }
  private async saveDefinition(em: EntityManager, d: CustomFieldDefinition) {
    try {
      await em.persist(d).flush();
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException("Custom field key already exists");
      }
      throw error;
    }
  }
  async updateDefinition({
    id,
    validations,
    ...fields
  }: UpdateCustomFieldDefinitionInput) {
    authorize("update", this.workspace);
    return await this.em.transactional(async (em) => {
      const d = await this.definition(id, em, true);
      if (!d) {
        throw new NotFoundException("Custom field definition not found");
      }
      if (validations !== undefined) {
        const rules = parseValidations(d.type, validations ?? {}, [
          ...this.entities.keys(),
        ]);
        if (rules.target_entity_type !== d.validations.target_entity_type) {
          throw new BadRequestException("Reference target type cannot change");
        }
        d.validations = rules;
      }
      Object.assign(
        d,
        parse(
          fieldsSchema.partial(),
          Object.fromEntries(
            Object.entries(fields).filter(([, v]) => v !== undefined),
          ),
        ),
      );
      await this.saveDefinition(em, d);
      return d;
    });
  }
  async deleteDefinition(id: string) {
    authorize("update", this.workspace);
    return await this.em.transactional(async (em) => {
      const d = await this.definition(id, em, true);
      if (!d) {
        throw new NotFoundException("Custom field definition not found");
      }
      em.persist(
        em.create(CustomFieldDeletion, {
          id: d.id,
          workspace: d.workspace,
          entityType: d.entityType,
        }),
      );
      em.remove(d);
      return d.id;
    });
  }
  /** Drain up to 100 short transactions per run so unrelated edits can proceed between batches. */
  async purgeDeletedFields(): Promise<void> {
    for (let batch = 0; batch < 100; batch++) {
      if (!(await this.purgeDeletionBatch())) {
        return;
      }
    }
  }

  private async purgeDeletionBatch(): Promise<boolean> {
    return await this.em.transactional(async (em) => {
      const [deletion] = await em.find(
        CustomFieldDeletion,
        {},
        {
          orderBy: { id: "asc" },
          lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
          limit: 1,
        },
      );
      if (!deletion) {
        return false;
      }
      const registered = this.registration(deletion.entityType);
      const limit = 100;
      const owners = await em.find(
        registered.entity,
        {
          workspace: deletion.workspace.id,
          customFields: { $hasKey: deletion.id },
        },
        { orderBy: { id: "asc" }, limit, lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      for (const owner of owners) {
        Reflect.deleteProperty(owner.customFields, deletion.id);
      }
      if (owners.length < limit) {
        em.remove(deletion);
      }
      return true;
    });
  }
  async read(owner: CustomFieldOwner, keys: string[]) {
    const match = [...this.entities].find(
      ([, registration]) => owner instanceof registration.entity,
    );
    if (!match) {
      throw new BadRequestException("Unknown custom field owner");
    }
    const [entityType] = match;
    authorize("read", this.registration(entityType).entity);
    if (owner.workspace.id !== this.workspace.id) {
      throw new ForbiddenException();
    }
    parse(z.array(fieldKey).max(128), keys);
    const defs = await this.em.find(CustomFieldDefinition, {
      workspace: owner.workspace.id,
      entityType,
      key: { $in: keys },
    });
    const byKey = new Map(defs.map((d) => [d.key, d]));
    return keys.map((key) => {
      const d = byKey.get(key);
      return d ? describe(owner, d) : null;
    });
  }
  async set(input: SetCustomFieldsInput) {
    const { entityType, entityId, fields } = input;
    const registered = this.registration(entityType);
    authorize("update", registered.entity);
    const patch = async (em: EntityManager) => {
      const owner = await em.findOne(
        registered.entity,
        { workspace: this.workspace.id, id: parse(z.uuid(), entityId) },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!owner) {
        throw new NotFoundException("Custom field owner not found");
      }
      authorize("update", owner);
      registered.beforeUpdate?.(owner, this.authContext);
      const touched = await this.apply(em, entityType, owner, fields);
      await em.flush();
      return {
        customFields: touched.map((d) => describe(owner, d)),
      };
    };
    // Reciprocal references can lock their two owners in opposite order.
    try {
      return await this.em.transactional(patch, { clear: true });
    } catch (error) {
      if (!(error instanceof DeadlockException)) {
        throw error;
      }
      return await this.em.transactional(patch, { clear: true });
    }
  }
  /**
   * Applies a patch in the caller's owner transaction, including initial required fields.
   * @param em - Transaction holding the owner row.
   * @param entityType - Registered resource discriminator.
   * @param owner - New or locked entity.
   * @param input - Changes addressed by definition ID or key.
   * @returns The definitions touched in input order.
   */
  async apply(
    em: EntityManager,
    entityType: string,
    owner: CustomFieldOwner,
    input: CustomFieldChange[],
  ) {
    if (!em.isInTransaction()) {
      throw new Error("Custom field changes require a transaction");
    }
    if (owner.workspace.id !== this.workspace.id) {
      throw new ForbiddenException();
    }
    const changes = parse(changesSchema, input);
    const workspace = owner.workspace.id;
    const defs = await em.find(
      CustomFieldDefinition,
      { workspace, entityType },
      { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: "asc" } },
    );
    const byKey = new Map(defs.map((d) => [d.key, d]));
    const byId = new Map(defs.map((d) => [d.id, d]));
    const values = new Map(
      Object.entries(owner.customFields ?? {}).filter(([id]) => byId.has(id)),
    );
    const touched = new Set<CustomFieldDefinition>();
    for (const { key, definitionId, value } of changes) {
      const d = definitionId
        ? byId.get(definitionId.toLowerCase())
        : byKey.get(key ?? "");
      if (!d || touched.has(d)) {
        throw new BadRequestException("Unknown or repeated custom field");
      }
      touched.add(d);
      if (value === null) {
        values.delete(d.id);
      } else {
        validateValue(d.type, d.validations, value);
        values.set(d.id, value);
      }
      if (d.validations.target_entity_type) {
        const targetEntityType = d.validations.target_entity_type;
        const ids = new Set(
          (value === null ? [] : Array.isArray(value) ? value : [value]).filter(
            (id): id is string => typeof id === "string",
          ),
        );
        const target = this.registration(targetEntityType).entity;
        if (ids.size) {
          authorize("read", target);
          const targets = await em.find(
            target,
            { workspace, id: { $in: [...ids] } },
            { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: "asc" } },
          );
          if (targets.length !== ids.size) {
            throw new BadRequestException("Unknown reference target");
          }
          for (const row of targets) {
            authorize("read", row);
          }
        }
        const source = {
          workspace,
          sourceEntityType: entityType,
          sourceEntityId: owner.id,
        };
        // The definition FK also includes workspace_id, already matched by source.
        await em.nativeDelete(CustomFieldReference, {
          ...source,
          [raw("definition_id")]: d.id,
        });
        for (const targetEntityId of ids) {
          em.persist(
            em.create(CustomFieldReference, {
              ...source,
              definition: d,
              targetEntityType,
              targetEntityId,
            }),
          );
        }
      }
    }
    for (const d of defs) {
      if (d.validations.required && !values.has(d.id)) {
        throw new BadRequestException(
          `Missing required custom field: ${d.key}`,
        );
      }
    }
    owner.customFields = Object.fromEntries(values);
    return [...touched];
  }
}
