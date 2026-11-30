import {
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  AuthContext,
  authorize,
  getAuthAbility,
  type WorkspaceRole,
} from "@nest-boot/auth";
import {
  ConnectionManager,
  OrderDirection,
} from "@nest-boot/graphql-connection";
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
import { CustomFieldDefinitionConnection } from "../dtos/custom-field-definition.connection.js";
import type { CustomFieldDefinitionInput } from "../dtos/custom-field-definition.input.js";
import type { CustomFieldDefinitionConnectionArgs } from "../dtos/custom-field-definition-connection.args.js";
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
import { getActiveWorkspaceRoles } from "../utils/get-active-workspace-roles.util.js";
import { getCustomFieldRuleViolation } from "../utils/get-custom-field-rule-violation.util.js";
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
    private readonly cm: ConnectionManager,
    @Inject(EntityManager) private readonly em: SqlEntityManager,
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
  async definitions(
    ownerType: string,
    args: CustomFieldDefinitionConnectionArgs,
  ) {
    authorize("read", this.registration(ownerType));
    return await this.cm.find(
      CustomFieldDefinitionConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: "position",
          direction: OrderDirection.ASC,
        },
      },
      { where: { workspace: this.workspace.id, ownerType } },
    );
  }
  private findDefinition(id: string, em: EntityManager, lock: boolean) {
    return em.findOne(
      CustomFieldDefinition,
      { workspace: this.workspace.id, id: parseCustomFieldInput(z.uuid(), id) },
      lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {},
    );
  }
  async definition(id: string) {
    const d = await this.findDefinition(id, this.em, false);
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
    readRoles,
    writeRoles,
    validations,
  }: CustomFieldDefinitionInput) {
    getAuthAbility().authorizeUnrestricted(
      "manage",
      this.registration(ownerType),
    );
    const data = {
      ...parseCustomFieldInput(customFieldDefinitionSchema, {
        key,
        name,
        description,
        position,
        readRoles,
        writeRoles,
      }),
      type,
      ownerType,
      workspace: this.workspace,
      validations: parseValidations(type, validations ?? {}),
    };
    this.validateAccess(data);
    return await this.em.transactional(
      async (em) => {
        const definition = em.create(CustomFieldDefinition, data);
        await this.saveDefinition(em, definition);
        return definition;
      },
      { clear: true },
    );
  }
  private validateAccess({
    readRoles,
    writeRoles,
    validations,
  }: {
    readRoles?: WorkspaceRole[] | null;
    writeRoles?: WorkspaceRole[] | null;
    validations: CustomFieldDefinition["validations"];
  }) {
    if (readRoles && writeRoles?.some((role) => !readRoles.includes(role))) {
      throw new BadRequestException("writeRoles must be a subset of readRoles");
    }
    if (validations.required && (readRoles != null || writeRoles != null)) {
      throw new BadRequestException(
        "Required custom fields must have unrestricted readRoles and writeRoles",
      );
    }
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
    return await this.em.transactional(
      async (em) => {
        const d = await this.lockManagedDefinition(id, em);
        const patch = {
          ...parseCustomFieldInput(
            customFieldDefinitionSchema.partial(),
            Object.fromEntries(
              Object.entries(fields).filter(([, value]) => value !== undefined),
            ),
          ),
          validations:
            validations === undefined
              ? d.validations
              : parseValidations(d.type, validations ?? {}),
        };
        this.validateAccess({ ...d, ...patch });
        Object.assign(d, patch);
        await this.saveDefinition(em, d);
        return d;
      },
      { clear: true },
    );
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
    const ownerTypes = [...this.owners.keys()];
    if (!ownerTypes.length) {
      return;
    }
    for (let batch = 0; batch < 100; batch++) {
      if (!(await this.purgeDeletionBatch(ownerTypes))) {
        return;
      }
    }
  }

  private async purgeDeletionBatch(ownerTypes: string[]): Promise<boolean> {
    return await this.em.transactional(async (em) => {
      const [deletion] = await em.find(
        CustomFieldDeletion,
        { ownerType: { $in: ownerTypes } },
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
      // QueryBuilder includes soft-deleted rows hidden by default ORM filters.
      const batch = em
        .createQueryBuilder(registered)
        .select("id")
        .where({
          workspace: deletion.workspace.id,
          customFields: { $hasKey: deletion.id },
        })
        .orderBy({ id: "asc" })
        .limit(limit)
        .setLockMode(LockMode.PESSIMISTIC_WRITE);
      const [column] =
        em.getMetadata(registered).properties.customFields.fieldNames;
      const { affectedRows } = await em
        .createQueryBuilder(registered)
        .with("cleanup_batch", batch, { columns: ["owner_id"] })
        .update({ customFields: raw("?? - ?::text", [column, deletion.id]) })
        .where({
          workspace: deletion.workspace.id,
          id: { $in: raw("select owner_id from cleanup_batch") },
        })
        // An explicit RETURNING prevents MikroORM from returning the raw-updated JSON.
        .returning("id")
        .execute("run");
      if (affectedRows < limit) {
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

  private matchesRoles(
    allowed: WorkspaceRole[] | null,
    roles: WorkspaceRole[],
  ) {
    const active = getActiveWorkspaceRoles(allowed);
    return active === null || active.some((role) => roles.includes(role));
  }

  async read(owner: CustomFieldOwner, keys: string[]) {
    const ownerType = this.ownerTypeOf(owner);
    if (owner.workspace.id !== this.workspace.id) {
      throw new ForbiddenException();
    }
    authorize("read", owner);
    parseCustomFieldInput(z.array(customFieldKeySchema).max(128), keys);
    const loader = this.definitionLoader(owner.workspace.id, ownerType);
    const definitions = await Promise.all(keys.map((key) => loader.load(key)));
    const roles = this.authContext.member?.roles ?? [];
    return definitions.map((d) =>
      d && this.matchesRoles(d.readRoles, roles)
        ? describeCustomField(owner, d)
        : null,
    );
  }
  /**
   * Applies a patch in the caller's owner transaction, including initial required fields.
   * @param em - Transaction holding the owner row.
   * @param owner - New or locked entity.
   * @param action - Resource operation performed by the caller.
   * @param input - Changes addressed by definition ID or key.
   */
  async apply(
    em: EntityManager,
    owner: CustomFieldOwner,
    action: "create" | "update",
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
    if (changes.length) {
      authorize("read", owner);
      authorize(action, owner);
    }
    const roles = this.authContext.member?.roles ?? [];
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
      if (
        !this.matchesRoles(d.readRoles, roles) ||
        !this.matchesRoles(d.writeRoles, roles)
      ) {
        throw new ForbiddenException();
      }
      touched.add(d);
      if (value === null) {
        values.delete(d.id);
      } else {
        values.set(d.id, validateValue(d.type, d.validations, value));
      }
    }
    for (const d of defs) {
      if (
        d.validations.required &&
        getCustomFieldRuleViolation(
          d.type,
          { required: true },
          values.get(d.id),
        )
      ) {
        throw new BadRequestException(
          `Missing required custom field: ${d.key}`,
        );
      }
    }
    owner.customFields = Object.fromEntries(values);
  }
}
