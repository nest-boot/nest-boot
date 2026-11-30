import { type Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import * as auth from "@nest-boot/auth";
import {
  AuthAbility,
  AuthContext,
  entities,
  Workspace,
  workspaceEntities,
} from "@nest-boot/auth";
import { BaseEntity, getDatabaseConfig } from "@nest-boot/database";

import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import { CustomFieldDeletion } from "../../src/entities/custom-field-deletion.entity.js";
import { CustomFieldType } from "../../src/enums/custom-field-type.enum.js";
import { CustomFieldRetentionScheduler } from "../../src/schedulers/custom-field-retention.scheduler.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { createCustomFieldResolver } from "../../src/utils/create-custom-field-resolver.util.js";
import { createCustomFieldRootResolver } from "../../src/utils/create-custom-field-root-resolver.util.js";
import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";

@Entity()
class Issue extends mixinCustomFields(BaseEntity) {
  @ManyToOne(() => Workspace, { ref: true })
  workspace!: Ref<Workspace>;
}

let orm: MikroORM;
beforeAll(async () => {
  const { metadataProvider } = await getDatabaseConfig();
  orm = await MikroORM.init({
    dbName: "memory://",
    metadataProvider,
    metadataCache: { enabled: false },
    entities: [
      ...entities,
      ...workspaceEntities,
      Issue,
      CustomFieldDefinition,
      CustomFieldDeletion,
    ],
  });
  await orm.em.execute("create role authenticated");
  await orm.em.execute("create role anonymous");
  await orm.schema.create();
});
afterAll(async () => {
  await orm?.close(true);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** @returns An isolated workspace, its resource and an authorized service. */
async function fixture() {
  const em = orm.em.fork();
  const workspace = em.create(Workspace, { name: "Test workspace" });
  const issue = em.create(Issue, { workspace });
  await em.flush();
  const context = new AuthContext(em, {});
  const selectedWorkspace = vi
    .spyOn(context, "authWorkspace", "get")
    .mockReturnValue(workspace);
  const ability = new AuthAbility([{ action: "manage", subject: "all" }]);
  vi.spyOn(auth, "getAuthAbility").mockReturnValue(ability);
  vi.spyOn(auth, "authorize").mockImplementation(
    ability.authorize.bind(ability),
  );
  const owners = new Map([["Issue", Issue]]);
  const service = new CustomFieldService(em, context, owners);
  const resolver = createCustomFieldRootResolver(owners, service) as ReturnType<
    typeof createCustomFieldRootResolver
  > & {
    createCustomFieldDefinition: CustomFieldService["createDefinition"];
    customFieldDefinitions: CustomFieldService["definitions"];
    ownerType: (definition: CustomFieldDefinition) => string;
  };
  assert(resolver);
  const fields = new (createCustomFieldResolver(Issue))(service);
  const definitionInput = {
    ownerType: "Issue",
    key: "estimate",
    type: CustomFieldType.INTEGER,
    name: "Estimate",
  };
  return {
    em,
    workspace,
    issue,
    selectedWorkspace,
    ability,
    service,
    resolver,
    fields,
    definitionInput,
  };
}

it("creates, patches, renames and clears a persisted custom field", async () => {
  const { em, issue, service, resolver, fields, definitionInput } =
    await fixture();
  const definition =
    await resolver.createCustomFieldDefinition(definitionInput);
  expect(resolver.ownerType(definition)).toBe("Issue");
  expect(await resolver.customFieldDefinitions("Issue")).toEqual([definition]);
  expect(await resolver.customFieldDefinition(definition.id)).toBe(definition);
  await expect(service.createDefinition(definitionInput)).rejects.toMatchObject(
    { status: 409 },
  );
  em.clear();
  const owner = await em.findOneOrFail(Issue, issue.id);
  await em.transactional((tx) =>
    service.apply(tx, owner, [{ key: "estimate", value: 3 }]),
  );
  expect((await em.fork().findOneOrFail(Issue, issue.id)).customFields).toEqual(
    { [definition.id]: 3 },
  );
  expect(await fields.customField(owner, "estimate")).toMatchObject({
    value: 3,
  });
  await resolver.updateCustomFieldDefinition({
    id: definition.id,
    key: "points",
    validations: { min: 1 },
  });
  expect(await fields.customFields(owner, ["estimate", "points"])).toEqual([
    null,
    expect.objectContaining({ value: 3 }),
  ]);
  await expect(
    em.transactional((tx) =>
      service.apply(tx, owner, [{ key: "points", value: 0 }]),
    ),
  ).rejects.toThrow();
  await em.transactional((tx) =>
    service.apply(tx, owner, [{ definitionId: definition.id, value: null }]),
  );
  expect((await fields.customField(owner, "points"))?.value).toBeNull();
  expect((await em.fork().findOneOrFail(Issue, issue.id)).customFields).toEqual(
    {},
  );
});

it("hides a deleted definition immediately and purges its values in batches", async () => {
  const { em, workspace, issue, service, resolver, fields, definitionInput } =
    await fixture();
  const removed = await service.createDefinition(definitionInput);
  const kept = await service.createDefinition({
    ...definitionInput,
    key: "keep",
  });
  const values = { [removed.id]: 1, [kept.id]: 2 };
  issue.customFields = { ...values };
  for (let i = 0; i < 100; i++) {
    em.create(Issue, { workspace, customFields: { ...values } });
  }
  await em.flush();
  expect(await resolver.deleteCustomFieldDefinition(removed.id)).toBe(
    removed.id,
  );
  expect(await resolver.customFieldDefinition(removed.id)).toBeNull();
  expect(await fields.customField(issue, removed.key)).toBeNull();
  expect(await em.count(CustomFieldDeletion, { id: removed.id })).toBe(1);
  const scheduler = new CustomFieldRetentionScheduler(service);
  await scheduler.purgeDeletedFields();
  const clean = em.fork();
  const rows = await clean.find(Issue, { workspace: workspace.id });
  expect(rows).toHaveLength(101);
  for (const row of rows) {
    expect(row.customFields).toEqual({ [kept.id]: 2 });
  }
  expect(await clean.count(CustomFieldDeletion, { id: removed.id })).toBe(0);
});

it("rejects invalid changes and keeps definition management scoped to the workspace", async () => {
  const {
    em,
    selectedWorkspace,
    issue,
    service,
    resolver,
    definitionInput,
    ability,
  } = await fixture();
  const definition = await service.createDefinition({
    ...definitionInput,
    validations: { required: true },
  });
  await expect(service.apply(em, issue, [])).rejects.toThrow(
    "require a transaction",
  );
  await expect(
    em.transactional((tx) => service.apply(tx, issue, [])),
  ).rejects.toThrow("Missing required");
  await expect(
    em.transactional((tx) =>
      service.apply(tx, issue, [
        { definitionId: definition.id, value: 1 },
        { key: definition.key, value: 2 },
      ]),
    ),
  ).rejects.toThrow("repeated");
  await expect(service.read({ ...issue }, ["estimate"])).rejects.toThrow(
    "Unknown custom field owner",
  );
  await expect(service.definitions("Unknown")).rejects.toThrow(
    "Unknown custom field owner type",
  );
  ability.update([
    { action: "manage", subject: Issue, conditions: { id: issue.id } },
  ]);
  await expect(
    resolver.deleteCustomFieldDefinition(definition.id),
  ).rejects.toMatchObject({ status: 403 });
  selectedWorkspace.mockReturnValue(null);
  await expect(service.read(issue, ["estimate"])).rejects.toThrow(
    "Select a workspace",
  );
  selectedWorkspace.mockReturnValue(new Workspace());
  await expect(
    resolver.updateCustomFieldDefinition({
      id: definition.id,
      name: "Changed",
    }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    em.transactional((tx) => service.apply(tx, issue, [])),
  ).rejects.toMatchObject({ status: 403 });
});
