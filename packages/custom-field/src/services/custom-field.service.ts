import {
  EntityManager,
  LockMode,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import { AuthContext, authorize, getAuthAbility } from "@nest-boot/auth";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import DataLoader from "dataloader";
import { z } from "zod";

import { CUSTOM_FIELD_OWNERS } from "../custom-field.constants.js";
import type { CustomFieldDefinitionInput } from "../dtos/custom-field-definition.input.js";
import type { UpdateCustomFieldDefinitionInput } from "../dtos/update-custom-field-definition.input.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldDeletion } from "../entities/custom-field-deletion.entity.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { changesSchema } from "../schemas/custom-field-changes.schema.js";
import { customFieldDefinitionSchema } from "../schemas/custom-field-definition.schema.js";
import { customFieldKeySchema } from "../schemas/custom-field-key.schema.js";
import type { CustomFieldChange } from "../types/custom-field-change.type.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";
import { describeCustomField } from "../utils/describe-custom-field.util.js";
import { parseCustomFieldInput } from "../utils/parse-custom-field-input.util.js";
import { parseValidations } from "../utils/parse-validations.util.js";
import { validateValue } from "../utils/validate-value.util.js";

@Injectable()
export class CustomFieldService {
  private readonly definitionLoaders = new WeakMap<
    EntityManager,
    Map<string, DataLoader<string, CustomFieldDefinition | null>>
  >();

  constructor(
    private readonly em: EntityManager,
    private readonly authContext: AuthContext,
    @Inject(CUSTOM_FIELD_OWNERS)
    private readonly owners: ReadonlyMap<string, CustomFieldOwnerClass>,
  ) {}
  private get workspace() {
    const workspace = this.authContext.authWorkspace;
    if (!workspace) {
      throw new ForbiddenException("Select a workspace");
    }
    return workspace;
  }
  private registration(type: string) {
    const registered = this.owners.get(type);
    if (!registered) {
      throw new BadRequestException("Unknown custom field owner type");
    }
    return registered;
  }
  async definitions(ownerType: string) {
    authorize("read", this.registration(ownerType));
    return await this.em.find(
      CustomFieldDefinition,
      { workspace: this.workspace.id, ownerType },
      { orderBy: { position: "asc", id: "asc" } },
    );
  }
  private findDefinition(id: string, em: EntityManager, lock: boolean) {
    return em.findOne(
      CustomFieldDefinition,
      { workspace: this.workspace.id, id: parseCustomFieldInput(z.uuid(), id) },
      lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {},
    );
  }
  async definition(id: string, em = this.em, lock = false) {
    const d = await this.findDefinition(id, em, lock);
    if (d) {
      authorize("read", this.registration(d.ownerType));
    }
    return d;
  }
  private async lockManagedDefinition(id: string, em: EntityManager) {
    const definition = await this.findDefinition(id, em, true);
    if (!definition) {
      throw new NotFoundException("Custom field definition not found");
    }
    getAuthAbility().authorizeUnrestricted(
      "manage",
      this.registration(definition.ownerType),
    );
    return definition;
  }
  async createDefinition({
    ownerType,
    type,
    key,
    name,
    description,
    position,
    validations,
  }: CustomFieldDefinitionInput) {
    getAuthAbility().authorizeUnrestricted(
      "manage",
      this.registration(ownerType),
    );
    const d = this.em.create(CustomFieldDefinition, {
      ...parseCustomFieldInput(customFieldDefinitionSchema, {
        key,
        name,
        description,
        position,
      }),
      type,
      ownerType,
      workspace: this.workspace,
      validations: parseValidations(type, validations ?? {}),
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
    return await this.em.transactional(async (em) => {
      const d = await this.lockManagedDefinition(id, em);
      if (validations !== undefined) {
        d.validations = parseValidations(d.type, validations ?? {});
      }
      Object.assign(
        d,
        parseCustomFieldInput(
          customFieldDefinitionSchema.partial(),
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
    return await this.em.transactional(async (em) => {
      const d = await this.lockManagedDefinition(id, em);
      em.persist(
        em.create(CustomFieldDeletion, {
          id: d.id,
          workspace: d.workspace,
          ownerType: d.ownerType,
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
      const registered = this.registration(deletion.ownerType);
      const limit = 100;
      const owners = await em.find(
        registered,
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
  private ownerTypeOf(owner: CustomFieldOwner) {
    const type = owner.constructor.name;
    if (this.owners.get(type) !== owner.constructor) {
      throw new BadRequestException("Unknown custom field owner");
    }
    return type;
  }
  private definitionLoader(workspace: string, ownerType: string) {
    const em = this.em.getContext();
    let scopes = this.definitionLoaders.get(em);
    if (!scopes) {
      scopes = new Map();
      this.definitionLoaders.set(em, scopes);
    }
    const scope = `${workspace}:${ownerType}`;
    let loader = scopes.get(scope);
    if (!loader) {
      loader = new DataLoader<string, CustomFieldDefinition | null>(
        async (keys) => {
          const definitions = await em.find(CustomFieldDefinition, {
            workspace,
            ownerType,
            key: { $in: [...new Set(keys)] },
          });
          const byKey = new Map(definitions.map((d) => [d.key, d]));
          return keys.map((key) => byKey.get(key) ?? null);
        },
        // A later mutation in this request can rename or delete a definition.
        { cache: false },
      );
      scopes.set(scope, loader);
    }
    return loader;
  }

  async read(owner: CustomFieldOwner, keys: string[]) {
    const ownerType = this.ownerTypeOf(owner);
    if (owner.workspace.id !== this.workspace.id) {
      throw new ForbiddenException();
    }
    authorize("read", owner, "customFields");
    parseCustomFieldInput(z.array(customFieldKeySchema).max(128), keys);
    const loader = this.definitionLoader(owner.workspace.id, ownerType);
    const definitions = await Promise.all(keys.map((key) => loader.load(key)));
    return definitions.map((d) => (d ? describeCustomField(owner, d) : null));
  }
  /**
   * Applies a patch in the caller's owner transaction, including initial required fields.
   * @param em - Transaction holding the owner row.
   * @param owner - New or locked entity.
   * @param input - Changes addressed by definition ID or key.
   */
  async apply(
    em: EntityManager,
    owner: CustomFieldOwner,
    input: CustomFieldChange[],
  ) {
    const ownerType = this.ownerTypeOf(owner);
    if (!em.isInTransaction()) {
      throw new Error("Custom field changes require a transaction");
    }
    if (owner.workspace.id !== this.workspace.id) {
      throw new ForbiddenException();
    }
    const changes = parseCustomFieldInput(changesSchema, input);
    const workspace = owner.workspace.id;
    const defs = await em.find(
      CustomFieldDefinition,
      { workspace, ownerType },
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
    }
    for (const d of defs) {
      if (d.validations.required && !values.has(d.id)) {
        throw new BadRequestException(
          `Missing required custom field: ${d.key}`,
        );
      }
    }
    owner.customFields = Object.fromEntries(values);
  }
}
