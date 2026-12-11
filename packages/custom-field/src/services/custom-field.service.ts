import {
  EntityManager,
  LockMode,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import {
  authorize,
  getAuthAbility,
  Workspace,
  WorkspaceMember,
  type WorkspaceRole,
} from "@nest-boot/auth";
import {
  ConnectionManager,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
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
import type { CreateCustomFieldDefinitionInput } from "../dtos/create-custom-field-definition.input.js";
import { CustomFieldDefinitionConnection } from "../dtos/custom-field-definition.connection.js";
import type { CustomFieldDefinitionConnectionArgs } from "../dtos/custom-field-definition-connection.args.js";
import type { UpdateCustomFieldDefinitionInput } from "../dtos/update-custom-field-definition.input.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { CustomFieldDefinitionRepository } from "../repositories/custom-field-definition.repository.js";
import { changesSchema } from "../schemas/custom-field-changes.schema.js";
import { customFieldDefinitionSchema } from "../schemas/custom-field-definition.schema.js";
import { customFieldKeysSchema } from "../schemas/custom-field-key.schema.js";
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
    private readonly customFieldDefinitionRepository: CustomFieldDefinitionRepository,
    private readonly cm: ConnectionManager,
    private readonly em: EntityManager,
    @Inject(CUSTOM_FIELD_OWNERS)
    private readonly owners: ReadonlyMap<string, CustomFieldOwnerClass>,
  ) {}
  private get workspace() {
    const workspace = RequestContext.isActive()
      ? RequestContext.get(Workspace)
      : undefined;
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
  async listDefinitions(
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
    return this.customFieldDefinitionRepository.withManager(em).findOne(
      {
        workspace: this.workspace.id,
        id: parseCustomFieldInput(z.uuid(), id),
      },
      lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {},
    );
  }
  async getDefinition(id: string) {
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
  }: CreateCustomFieldDefinitionInput) {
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
    this.validateDefinitionAccessRules(data);
    return await this.em.transactional(
      async (em) => {
        const definition = this.customFieldDefinitionRepository
          .withManager(em)
          .create(data);
        await this.saveDefinition(em, definition);
        return definition;
      },
      { clear: true },
    );
  }
  private validateDefinitionAccessRules({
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
        this.validateDefinitionAccessRules({ ...d, ...patch });
        Object.assign(d, patch);
        await this.saveDefinition(em, d);
        return d;
      },
      { clear: true },
    );
  }
  async deleteDefinition(id: string) {
    return await this.em.transactional(
      async (em) => {
        const definition = await this.lockManagedDefinition(id, em);
        definition.deletedAt = new Date();
        return definition.id;
      },
      { clear: true },
    );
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
          const definitions = await this.customFieldDefinitionRepository
            .withManager(em)
            .find({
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
    parseCustomFieldInput(customFieldKeysSchema, keys);
    const loader = this.definitionLoader(owner.workspace.id, ownerType);
    const definitions = await Promise.all(keys.map((key) => loader.load(key)));
    const roles =
      (RequestContext.isActive()
        ? RequestContext.get(WorkspaceMember)?.roles
        : undefined) ?? [];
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
  async applyValueChanges(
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
    const roles =
      (RequestContext.isActive()
        ? RequestContext.get(WorkspaceMember)?.roles
        : undefined) ?? [];
    const workspace = owner.workspace.id;
    const defs = await this.customFieldDefinitionRepository
      .withManager(em)
      .find(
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
