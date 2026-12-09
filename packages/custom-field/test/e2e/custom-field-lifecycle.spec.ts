import { type Ref, t, UnderscoreNamingStrategy } from "@mikro-orm/core";
import {
  Entity,
  Filter,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import {
  AuthAbility,
  entities,
  Workspace,
  workspaceEntities,
  WorkspaceMember,
  WorkspaceRole,
} from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";

import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import { CustomFieldType } from "../../src/enums/custom-field-type.enum.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldRetentionScheduler } from "../../src/schedulers/custom-field-retention.scheduler.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { CustomFieldRetentionService } from "../../src/services/custom-field-retention.service.js";
import type { CustomFieldOwnerClass } from "../../src/types/custom-field-owner-class.type.js";
import { createCustomFieldResolver } from "../../src/utils/create-custom-field-resolver.util.js";
import { createCustomFieldRootResolver } from "../../src/utils/create-custom-field-root-resolver.util.js";
import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";

@Entity()
@Filter({ name: "active", cond: { deletedAt: null }, default: true })
class Issue extends mixinCustomFields(BaseEntity) {
  @ManyToOne(() => Workspace, { ref: true })
  workspace!: Ref<Workspace>;

  @Property({ type: t.datetime, nullable: true })
  deletedAt: Date | null = null;
}

@Entity()
class WorkspaceItem extends mixinCustomFields(BaseEntity) {
  @ManyToOne(() => Workspace, { ref: true, primary: true })
  workspace!: Ref<Workspace>;
}

let orm: MikroORM;
beforeAll(async () => {
  orm = await MikroORM.init({
    dbName: "memory://",
    metadataCache: { enabled: false },
    namingStrategy: class extends UnderscoreNamingStrategy {
      override propertyToColumnName(name: string, object?: boolean) {
        return name === "customFields"
          ? "field_values"
          : super.propertyToColumnName(name, object);
      }
    },
    entities: [
      ...entities,
      ...workspaceEntities,
      Issue,
      WorkspaceItem,
      CustomFieldDefinition,
    ],
  });
  await orm.em.execute("create role authenticated");
  await orm.em.execute("create role anonymous");
  await orm.schema.create();
});
afterAll(async () => {
  await orm?.close(true);
});

/** @returns Isolated fixture state and its bound RequestContext. */
async function createFixture() {
  const em = orm.em.fork();
  const workspace = em.create(Workspace, { name: "Test workspace" });
  const issue = em.create(Issue, { workspace });
  await em.flush();
  const ability = new AuthAbility([{ action: "manage", subject: "all" }]);
  const requestContext = new RequestContext({ type: "test" });
  requestContext.set(Workspace, workspace);
  requestContext.set(AuthAbility, ability);
  const setWorkspace = (value: Workspace | null) => {
    if (value) {
      requestContext.set(Workspace, value);
    } else {
      requestContext.delete(Workspace);
    }
  };
  const setMember = (value: WorkspaceMember | null) => {
    if (value) {
      requestContext.set(WorkspaceMember, value);
    } else {
      requestContext.delete(WorkspaceMember);
    }
  };
  const owners = new Map<string, CustomFieldOwnerClass>([["Issue", Issue]]);
  const service = new CustomFieldService(new ConnectionManager(em), em, owners);
  const RootResolver = createCustomFieldRootResolver(
    owners,
    CustomFieldRootResolver,
  );
  const resolver = new RootResolver(service) as CustomFieldRootResolver & {
    createCustomFieldDefinition: CustomFieldService["createDefinition"];
    customFieldDefinitions: CustomFieldService["listDefinitions"];
    ownerType: (definition: CustomFieldDefinition) => string;
    readRoles: (definition: CustomFieldDefinition) => WorkspaceRole[] | null;
    writeRoles: (definition: CustomFieldDefinition) => WorkspaceRole[] | null;
  };
  const fields = new (createCustomFieldResolver(Issue))(service);
  const definitionInput = {
    ownerType: "Issue",
    key: "estimate",
    type: CustomFieldType.INTEGER,
    name: "Estimate",
  };
  return {
    requestContext,
    ctx: {
      em,
      workspace,
      issue,
      setWorkspace,
      setMember,
      owners,
      ability,
      service,
      resolver,
      fields,
      definitionInput,
    },
  };
}

/**
 * Executes `callback` inside an active RequestContext for a fresh fixture.
 * @param callback - Async test body receiving the isolated fixture context.
 * @returns Promise resolved when `callback` completes.
 */
async function withFixture<T>(
  callback: (
    ctx: Awaited<ReturnType<typeof createFixture>>["ctx"],
  ) => Promise<T>,
): Promise<T> {
  const { requestContext, ctx } = await createFixture();
  return await RequestContext.run(() => callback(ctx), requestContext);
}

it("pages definitions in position and ID order and combines key filters with search", async () => {
  await withFixture(async ({ service, definitionInput, setWorkspace, em }) => {
    for (const [key, position] of [
      ["third", null],
      ["first", "a"],
      ["second", "a"],
    ] as const) {
      await service.createDefinition({ ...definitionInput, key, position });
    }
    const first = await service.listDefinitions("Issue", { first: 1 });
    expect(first.edges.map(({ node }) => node.key)).toEqual(["first"]);
    const rest = await service.listDefinitions("Issue", {
      first: 2,
      after: first.pageInfo.endCursor,
    });
    expect(rest.edges.map(({ node }) => node.key)).toEqual(["second", "third"]);
    expect(rest.pageInfo.hasNextPage).toBe(false);
    const previous = await service.listDefinitions("Issue", {
      last: 2,
      before: rest.pageInfo.endCursor,
    });
    expect(previous.edges.map(({ node }) => node.key)).toEqual([
      "first",
      "second",
    ]);
    expect(
      (
        await service.listDefinitions("Issue", {
          first: 2,
          filter: { key: "second" },
          query: "name:Estimate AND type:integer",
        })
      ).edges.map(({ node }) => node.key),
    ).toEqual(["second"]);
    expect(
      (
        await service.listDefinitions("Issue", {
          first: 2,
          filter: { key: "first" },
          query: "key:second",
        })
      ).edges,
    ).toEqual([]);
    const other = em.create(Workspace, { name: "Other workspace" });
    await em.flush();
    setWorkspace(other);
    expect(
      (
        await service.listDefinitions("Issue", {
          first: 2,
          filter: { key: "first" },
        })
      ).edges,
    ).toEqual([]);
  });
});

it("allows the next write on the same manager after a conflicting create", async () => {
  await withFixture(async ({ em, service, definitionInput }) => {
    await service.createDefinition(definitionInput);
    await expect(
      service.createDefinition(definitionInput),
    ).rejects.toMatchObject({ status: 409 });
    const next = await service.createDefinition({
      ...definitionInput,
      key: "priority",
    });
    expect(
      await em
        .fork()
        .count(CustomFieldDefinition, { workspace: next.workspace.id }),
    ).toBe(2);
    expect(next.key).toBe("priority");
  });
});

it("keeps the caller's definition unchanged after a conflicting rename", async () => {
  await withFixture(async ({ em, service, definitionInput }) => {
    const estimate = await service.createDefinition(definitionInput);
    const priority = await service.createDefinition({
      ...definitionInput,
      key: "priority",
      name: "Priority",
    });

    await expect(
      service.updateDefinition({ id: priority.id, key: estimate.key }),
    ).rejects.toMatchObject({ status: 409 });
    const stored = await em
      .fork()
      .findOneOrFail(CustomFieldDefinition, priority.id);
    expect(stored.key).toBe("priority");
    expect(priority.key).toBe("priority");

    await service.updateDefinition({ id: priority.id, key: "urgency" });
    expect(priority.key).toBe("urgency");
  });
});

it("creates, patches, renames and clears a persisted custom field", async () => {
  await withFixture(
    async ({ em, issue, service, resolver, fields, definitionInput }) => {
      const definition =
        await resolver.createCustomFieldDefinition(definitionInput);
      expect(resolver.ownerType(definition)).toBe("Issue");
      expect(
        (
          await resolver.customFieldDefinitions("Issue", { first: 1 })
        ).edges.map(({ node }) => node),
      ).toEqual([definition]);
      expect(await resolver.customFieldDefinition(definition.id)).toBe(
        definition,
      );
      em.clear();
      const owner = await em.findOneOrFail(Issue, issue.id);
      await em.transactional((tx) =>
        service.applyValueChanges(tx, owner, "update", [
          { key: "estimate", value: "3" },
        ]),
      );
      expect(
        (await em.fork().findOneOrFail(Issue, issue.id)).customFields,
      ).toEqual({ [definition.id]: 3 });
      expect(await fields.customField(owner, "estimate")).toMatchObject({
        jsonValue: 3,
      });
      await resolver.updateCustomFieldDefinition({
        id: definition.id,
        key: "points",
        validations: { min: 1 },
      });
      expect(await fields.customFields(owner, ["estimate", "points"])).toEqual([
        null,
        expect.objectContaining({ jsonValue: 3 }),
      ]);
      await expect(
        em.transactional((tx) =>
          service.applyValueChanges(tx, owner, "update", [
            { key: "points", value: "0" },
          ]),
        ),
      ).rejects.toThrow();
      await em.transactional((tx) =>
        service.applyValueChanges(tx, owner, "update", [
          { definitionId: definition.id, value: null },
        ]),
      );
      expect((await fields.customField(owner, "points"))?.jsonValue).toBeNull();
      expect(
        (await em.fork().findOneOrFail(Issue, issue.id)).customFields,
      ).toEqual({});
    },
  );
});

it("hides a deleted definition immediately and purges its values in batches", async () => {
  await withFixture(
    async ({
      em,
      workspace,
      issue,
      service,
      resolver,
      fields,
      definitionInput,
      owners,
    }) => {
      // This older task belongs to an owner missing from the worker's registry.
      const pending = em.create(CustomFieldDefinition, {
        key: "pending",
        name: "Pending",
        type: CustomFieldType.TEXT,
        deletedAt: new Date(),
        workspace,
        ownerType: "File",
      });
      await em.flush();
      const removed = await service.createDefinition({
        ...definitionInput,
        validations: { required: true },
      });
      const kept = await service.createDefinition({
        ...definitionInput,
        key: "keep",
      });
      const values = { [removed.id]: 1, [kept.id]: 2 };
      const otherWorkspace = em.create(Workspace, { name: "Other workspace" });
      const otherIssue = em.create(Issue, {
        workspace: otherWorkspace,
        customFields: { ...values },
      });
      issue.customFields = { ...values };
      issue.deletedAt = new Date();
      for (let i = 0; i < 100; i++) {
        em.create(Issue, { workspace, customFields: { ...values } });
      }
      await em.flush();
      expect(await em.count(Issue, { workspace: workspace.id })).toBe(100);
      expect(await resolver.deleteCustomFieldDefinition(removed.id)).toBe(
        removed.id,
      );
      expect(await resolver.customFieldDefinition(removed.id)).toBeNull();
      expect(await fields.customField(issue, removed.key)).toBeNull();
      expect(
        await em.count(
          CustomFieldDefinition,
          { id: removed.id },
          { filters: false },
        ),
      ).toBe(1);
      expect(
        (await service.listDefinitions("Issue", { first: 10 })).edges.map(
          ({ node }) => node.id,
        ),
      ).toEqual([kept.id]);
      await expect(
        service.updateDefinition({ id: removed.id, name: "Old" }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(service.deleteDefinition(removed.id)).rejects.toMatchObject({
        status: 404,
      });
      const newIssue = em.create(Issue, { workspace });
      await em.transactional((tx) =>
        service.applyValueChanges(tx, newIssue, "create", []),
      );
      await expect(
        em.transactional((tx) =>
          service.applyValueChanges(tx, newIssue, "update", [
            { definitionId: removed.id, value: "88" },
          ]),
        ),
      ).rejects.toThrow("Unknown or repeated custom field");
      const replacement = await service.createDefinition(definitionInput);
      expect(replacement.id).not.toBe(removed.id);
      await em.transactional(async (tx) => {
        await service.applyValueChanges(tx, newIssue, "create", [
          { key: removed.key, value: "42" },
        ]);
        tx.persist(newIssue);
      });
      const scheduler = new CustomFieldRetentionScheduler(
        new CustomFieldRetentionService(em, owners),
      );
      owners.clear();
      await scheduler.purgeDeletedFieldValues();
      expect(
        await em.count(
          CustomFieldDefinition,
          { id: removed.id },
          { filters: false },
        ),
      ).toBe(1);
      owners.set("Issue", Issue);
      em.clear();
      await scheduler.purgeDeletedFieldValues();
      expect(
        em.getUnitOfWork().getIdentityMap().getStore(em.getMetadata(Issue))
          .size,
      ).toBe(0);
      const clean = em.fork();
      expect(
        (await clean.findOneOrFail(Issue, otherIssue.id)).customFields,
      ).toEqual(values);
      const rows = await clean.find(
        Issue,
        { workspace: workspace.id, id: { $ne: newIssue.id } },
        { filters: false },
      );
      expect(
        (await clean.findOneOrFail(Issue, newIssue.id)).customFields,
      ).toEqual({
        [replacement.id]: 42,
      });
      expect(rows).toHaveLength(101);
      for (const row of rows) {
        expect(row.customFields).toEqual({ [kept.id]: 2 });
      }
      expect(
        await clean.count(
          CustomFieldDefinition,
          { id: removed.id },
          { filters: false },
        ),
      ).toBe(0);
      expect(
        await clean.count(
          CustomFieldDefinition,
          { id: pending.id },
          { filters: false },
        ),
      ).toBe(1);
    },
  );
});

it("only updates the selected workspace when owners share a local ID", async () => {
  await withFixture(async ({ em, workspace, owners }) => {
    owners.set("WorkspaceItem", WorkspaceItem);
    const otherWorkspace = em.create(Workspace, { name: "Other workspace" });
    const deletion = em.create(CustomFieldDefinition, {
      key: "pending",
      name: "Pending",
      type: CustomFieldType.TEXT,
      deletedAt: new Date(),
      workspace,
      ownerType: "WorkspaceItem",
    });
    const item = em.create(WorkspaceItem, {
      workspace,
      customFields: { [deletion.id]: 1 },
    });
    const updatedAt = new Date("2020-01-01T00:00:00Z");
    em.create(WorkspaceItem, {
      id: item.id,
      workspace: otherWorkspace,
      updatedAt,
    });
    await em.flush();

    await new CustomFieldRetentionService(em, owners).purgeDeletedFieldValues();

    const clean = em.fork();
    expect(
      (
        await clean.findOneOrFail(WorkspaceItem, {
          id: item.id,
          workspace: workspace.id,
        })
      ).customFields,
    ).toEqual({});
    const other = await clean.findOneOrFail(WorkspaceItem, {
      id: item.id,
      workspace: otherWorkspace.id,
    });
    expect(other.updatedAt).toEqual(updatedAt);
    expect(
      await clean.count(
        CustomFieldDefinition,
        { id: deletion.id },
        { filters: false },
      ),
    ).toBe(0);
  });
});

it("rejects invalid changes and keeps definition management scoped to the workspace", async () => {
  await withFixture(
    async ({
      em,
      setWorkspace,
      issue,
      service,
      resolver,
      definitionInput,
      ability,
    }) => {
      const definition = await service.createDefinition({
        ...definitionInput,
        validations: { required: true },
      });
      await expect(
        service.applyValueChanges(em, issue, "update", []),
      ).rejects.toThrow("require a transaction");
      await expect(
        em.transactional((tx) =>
          service.applyValueChanges(tx, issue, "update", []),
        ),
      ).rejects.toThrow("Missing required");
      await expect(
        em.transactional((tx) =>
          service.applyValueChanges(tx, issue, "update", [
            { definitionId: definition.id, value: "1" },
            { key: definition.key, value: "2" },
          ]),
        ),
      ).rejects.toThrow("repeated");
      await expect(service.read({ ...issue }, ["estimate"])).rejects.toThrow(
        "Unknown custom field owner",
      );
      await expect(
        service.listDefinitions("Unknown", { first: 1 }),
      ).rejects.toThrow("Unknown custom field owner type");
      ability.update([
        { action: "manage", subject: Issue, conditions: { id: issue.id } },
      ]);
      await expect(
        resolver.deleteCustomFieldDefinition(definition.id),
      ).rejects.toMatchObject({ status: 403 });
      setWorkspace(null);
      await expect(service.read(issue, ["estimate"])).rejects.toThrow(
        "Select a workspace",
      );
      setWorkspace(new Workspace());
      await expect(
        resolver.updateCustomFieldDefinition({
          id: definition.id,
          name: "Changed",
        }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        em.transactional((tx) =>
          service.applyValueChanges(tx, issue, "update", []),
        ),
      ).rejects.toMatchObject({ status: 403 });
    },
  );
});

it("rejects invalid database strings before storing a definition or owner value", async () => {
  await withFixture(async ({ em, issue, service, definitionInput }) => {
    await expect(
      service.createDefinition({ ...definitionInput, name: "bad\0name" }),
    ).rejects.toMatchObject({ status: 400 });
    const definition = await service.createDefinition({
      ...definitionInput,
      type: CustomFieldType.JSON,
    });
    await expect(
      service.updateDefinition({ id: definition.id, description: "\uDC00" }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      em.transactional((tx) =>
        service.applyValueChanges(tx, issue, "update", [
          {
            key: definition.key,
            value: JSON.stringify({ nested: ["\uD800"] }),
          },
        ]),
      ),
    ).rejects.toMatchObject({
      status: 400,
      message:
        'Invalid json value at ["nested",0]: JSON strings must contain valid Unicode and cannot include U+0000',
    });
  });
});

it.each([CustomFieldType.TEXT, CustomFieldType.TEXT_LIST])(
  "rejects combining options and regex when creating or updating a %s definition",
  async (type) => {
    await withFixture(async ({ em, service, definitionInput }) => {
      const options = [{ id: "S", label: "Small" }];
      const regex = "^[A-Z]+$";
      const input = { ...definitionInput, type };
      const error = {
        status: 400,
        message: "options and regex are mutually exclusive",
      };
      await expect(
        service.createDefinition({ ...input, validations: { options, regex } }),
      ).rejects.toMatchObject(error);

      const definition = await service.createDefinition({
        ...input,
        validations: { options },
      });
      await expect(
        service.updateDefinition({
          id: definition.id,
          validations: { options, regex },
        }),
      ).rejects.toMatchObject(error);
      const saved = await em
        .fork()
        .findOneOrFail(CustomFieldDefinition, definition.id);
      expect(saved.validations).toEqual({ options });
      const updated = await service.updateDefinition({
        id: definition.id,
        validations: { regex },
      });
      expect(updated.validations).toEqual({ regex });
    });
  },
);

it("validates the resulting role policy before storing a new definition or patch", async () => {
  await withFixture(async ({ service, definitionInput }) => {
    const input = {
      ...definitionInput,
      readRoles: ["admin", "member"],
      writeRoles: ["member"],
    };
    await expect(
      service.createDefinition({ ...input, readRoles: [] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.createDefinition({ ...input, writeRoles: ["unknown"] }),
    ).rejects.toMatchObject({ status: 400 });
    for (const policy of [
      { readRoles: Object.values(WorkspaceRole) },
      { writeRoles: Object.values(WorkspaceRole) },
    ]) {
      await expect(
        service.createDefinition({
          ...definitionInput,
          ...policy,
          validations: { required: true },
        }),
      ).rejects.toMatchObject({ status: 400 });
    }
    const d = await service.createDefinition(input);
    await expect(
      service.updateDefinition({ id: d.id, readRoles: [] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(service.getDefinition(d.id)).resolves.toMatchObject({
      readRoles: input.readRoles,
      writeRoles: input.writeRoles,
    });
    await expect(
      service.updateDefinition({ id: d.id, readRoles: [], writeRoles: [] }),
    ).resolves.toMatchObject({ readRoles: [], writeRoles: [] });
    await expect(
      service.updateDefinition({ id: d.id, validations: { required: true } }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.updateDefinition({ id: d.id, readRoles: null }),
    ).resolves.toMatchObject({ readRoles: null, writeRoles: [] });
    await expect(
      service.updateDefinition({
        id: d.id,
        writeRoles: null,
        validations: { required: true },
      }),
    ).resolves.toMatchObject({ readRoles: null, writeRoles: null });
  });
});

it("requires a matching membership and instance permission for each submitted field", async () => {
  await withFixture(
    async ({ em, setMember, ability, issue, service, definitionInput }) => {
      const secret = await service.createDefinition({
        ...definitionInput,
        readRoles: ["owner", "admin"],
        writeRoles: ["admin"],
      });
      const open = await service.createDefinition({
        ...definitionInput,
        key: "open",
      });
      const update = (value: number | null) =>
        em.transactional((tx) =>
          service.applyValueChanges(tx, issue, "update", [
            { key: open.key, value: "1" },
            {
              definitionId: secret.id,
              value: value === null ? null : String(value),
            },
          ]),
        );
      const actor = Object.assign(new WorkspaceMember(), {
        roles: ["member", "admin"],
      });
      setMember(actor);
      await update(7);
      actor.roles = ["owner"];
      expect(await service.read(issue, [secret.key])).toMatchObject([
        { jsonValue: 7 },
      ]);
      await expect(update(null)).rejects.toMatchObject({ status: 403 });
      actor.roles = ["member"];
      expect(
        await service.read(issue, [secret.key, open.key, secret.key]),
      ).toEqual([null, expect.objectContaining({ jsonValue: 1 }), null]);
      await expect(update(42)).rejects.toMatchObject({ status: 403 });
      setMember(null);
      await expect(update(42)).rejects.toMatchObject({ status: 403 });
      expect(await service.read(issue, [secret.key])).toEqual([null]);
      actor.roles = ["admin"];
      setMember(actor);
      ability.update([
        { action: ["read", "create"], subject: Issue, fields: ["title"] },
        {
          action: "update",
          subject: Issue,
          conditions: { id: "another-issue" },
        },
      ]);
      await em.transactional((tx) =>
        service.applyValueChanges(tx, issue, "create", [
          { key: secret.key, value: "2" },
        ]),
      );
      expect(await service.read(issue, [secret.key])).toMatchObject([
        { jsonValue: 2 },
      ]);
      await expect(update(null)).rejects.toMatchObject({ status: 403 });
      ability.update([{ action: "update", subject: Issue }]);
      await expect(update(null)).rejects.toMatchObject({ status: 403 });
      ability.update([
        { action: ["read", "update"], subject: Issue, fields: ["title"] },
      ]);
      await update(null);
      expect(
        (await em.fork().findOneOrFail(Issue, issue.id)).customFields,
      ).toEqual({ [open.id]: 1 });
    },
  );
});

it("revokes stored role grants until the same workspace role is registered again", async () => {
  await withFixture(
    async ({ em, setMember, issue, service, resolver, definitionInput }) => {
      const actor = Object.assign(new WorkspaceMember(), {
        roles: ["member", "finance"],
      });
      setMember(actor);
      WorkspaceRole.FINANCE = "finance";
      try {
        const field = await service.createDefinition({
          ...definitionInput,
          readRoles: ["admin", "finance"],
          writeRoles: ["finance"],
        });
        const write = (value: number) =>
          em.transactional((tx) =>
            service.applyValueChanges(tx, issue, "update", [
              { key: field.key, value: String(value) },
            ]),
          );
        await write(7);
        delete WorkspaceRole.FINANCE;
        expect(resolver.readRoles(field)).toEqual(["admin"]);
        expect(resolver.writeRoles(field)).toEqual([]);
        await expect(service.read(issue, [field.key])).resolves.toEqual([null]);
        await expect(write(8)).rejects.toMatchObject({ status: 403 });

        actor.roles.push("admin");
        await expect(service.read(issue, [field.key])).resolves.toMatchObject([
          { jsonValue: 7 },
        ]);
        await expect(write(8)).rejects.toMatchObject({ status: 403 });
        actor.roles = ["member", "finance"];

        WorkspaceRole.FINANCE = "finance";
        expect(resolver.writeRoles(field)).toEqual(["finance"]);
        await expect(service.read(issue, [field.key])).resolves.toMatchObject([
          { jsonValue: 7 },
        ]);
        await write(9);
        expect(
          (await em.fork().findOneOrFail(Issue, issue.id)).customFields,
        ).toEqual({ [field.id]: 9 });
      } finally {
        delete WorkspaceRole.FINANCE;
      }
    },
  );
});
