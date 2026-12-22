import {
  createPostgresE2eContext,
  expectGraphQLError,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Custom fields (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    addWorkspaceMember,
    setWorkspaceMemberRoles,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('requires manage on the owner type for custom field definitions', async () => {
    const owner = await createAuthenticatedUser('Field administrator');
    const workspace = await createWorkspace(owner, 'Field permissions');
    const member = await createAuthenticatedUser('Field editor');
    const editor = await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerScope = { workspaceId: workspace.id, cookies: owner.cookies };
    const memberScope = { workspaceId: workspace.id, cookies: member.cookies };
    const issueManager = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Issue manager',
      memberId: null,
      permissions: ['ISSUE__MANAGE'],
    });
    const issueScope = {
      workspaceId: workspace.id,
      bearerToken: issueManager.apiKey,
    };
    const create = `mutation($type: CustomFieldOwnerType!) {
      createCustomFieldDefinition(input: {ownerType: $type, key: "size", name: "Size", type: TEXT}) { id }
    }`;
    const update = `mutation($id: ID!) {
      updateCustomFieldDefinition(input: {id: $id, name: "New size"}) { id }
    }`;
    const remove =
      'mutation($id: ID!) { deleteCustomFieldDefinition(id: $id) }';
    for (const [scope, type] of [
      [memberScope, 'ISSUE'],
      [issueScope, 'PROJECT'],
    ] as const) {
      const denied = await gql(create, { ...scope, variables: { type } });
      expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
    }

    const issue = await gql(create, {
      ...issueScope,
      variables: { type: 'ISSUE' },
    });
    const project = await gql(create, {
      ...ownerScope,
      variables: { type: 'PROJECT' },
    });
    expectNoGraphQLErrors(issue);
    expectNoGraphQLErrors(project);
    const issueId: string = issue.body.data.createCustomFieldDefinition.id;
    const projectId: string = project.body.data.createCustomFieldDefinition.id;
    for (const mutation of [update, remove]) {
      for (const scope of [memberScope, issueScope]) {
        const denied = await gql(mutation, {
          ...scope,
          variables: { id: projectId },
        });
        expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
      }
      expectNoGraphQLErrors(
        await gql(mutation, { ...issueScope, variables: { id: issueId } }),
      );
    }
    const filled = await gql(
      `mutation {
      createProject(input: {name: "Small project", customFields: [{key: "size", value: "S"}]}) {
        customField(key: "size") { jsonValue }
      }
    }`,
      memberScope,
    );
    expectNoGraphQLErrors(filled);
    expect(filled.body.data.createProject.customField.jsonValue).toBe('S');

    await setWorkspaceMemberRoles(owner, workspace.id, editor.id, ['ADMIN']);
    expectNoGraphQLErrors(
      await gql(update, { ...memberScope, variables: { id: projectId } }),
    );
    expectNoGraphQLErrors(
      await gql(create, { ...memberScope, variables: { type: 'ISSUE' } }),
    );
  });

  it('prices batch custom field reads by key and settles only executed child fields', async () => {
    const owner = await createAuthenticatedUser('Field cost owner');
    const workspace = await createWorkspace(owner, 'Field costs');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const setup = await gql(
      `mutation {
      createCustomFieldDefinition(input:{ownerType:PROJECT,key:"size",name:"Size",type:TEXT}) { id }
      createProject(input:{name:"Release"}) { id }
    }`,
      scope,
    );
    expectNoGraphQLErrors(setup);
    const variables = { id: setup.body.data.createProject.id as string };
    for (const [selection, requested, actual] of [
      ['customField(key:"size"){jsonValue}', 2, 2],
      ['customFields(keys:["size"]){jsonValue}', 2, 2],
      ['customFields(keys:[]){definition{key}}', 2, 2],
      ['customFields(keys:["size","missing","size"]){jsonValue}', 4, 4],
      ['customFields(keys:["size","missing","size"]){definition{key}}', 7, 6],
    ] as const) {
      const result = await gql(
        `query($id:ID!){project(id:$id){${selection}}}`,
        { ...scope, variables },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.extensions.cost).toMatchObject({
        requestedQueryCost: requested,
        actualQueryCost: actual,
      });
    }
  });

  it('accepts required custom fields from a service account with direct grants and rejects empty values', async () => {
    const owner = await createAuthenticatedUser('Required field owner');
    const workspace = await createWorkspace(owner, 'Required fields');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Project writer',
      memberId: null,
      permissions: ['PROJECT__WRITE'],
    });
    const writer = { workspaceId: workspace.id, bearerToken: key.apiKey };
    const definition = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, key:"codes", name:"Codes", type:TEXT_LIST, validations:{required:true}}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(definition);
    const create =
      'mutation($input:CreateProjectInput!){createProject(input:$input){id}}';
    const input = {
      name: 'Release',
      customFields: [{ key: 'codes', value: '["A"]' }],
    };
    const connection = ctx.migrationOrm.em.getConnection();
    const usage = () =>
      connection.execute(
        'select last_used_at is not null as used from api_key where id = ?',
        [key.entity.id],
      );
    expect(await usage()).toEqual([{ used: false }]);

    const attemptedName = 'Missing required codes';
    const failed = await gql(create, {
      ...writer,
      variables: { input: { name: attemptedName } },
    });
    expect(failed.body.errors[0].message).toContain(
      'Missing required custom field',
    );
    expect(
      await connection.execute(
        'select id from project where workspace_id = ? and name = ?',
        [workspace.id, attemptedName],
      ),
    ).toEqual([]);
    expect(await usage()).toEqual([{ used: true }]);
    const created = await gql(create, { ...writer, variables: { input } });
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const rejected = await gql(
      'mutation($id:ID!){updateProject(id:$id,input:{customFields:[{key:"codes",value:"[]"}]}){id}}',
      { ...writer, variables: { id } },
    );
    expect(rejected.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    const read = await gql(
      'query($id:ID!){project(id:$id){customField(key:"codes"){jsonValue}}}',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(read);
    expect(read.body.data.project.customField.jsonValue).toEqual(['A']);
  });

  it('enforces workspace role restrictions on Project custom fields through GraphQL', async () => {
    const owner = await createAuthenticatedUser('Role policy owner');
    const member = await createAuthenticatedUser('Role policy member');
    const workspace = await createWorkspace(owner, 'Role policies');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerScope = { workspaceId: workspace.id, cookies: owner.cookies };
    const memberScope = { workspaceId: workspace.id, cookies: member.cookies };
    const definition = await gql(
      `mutation {
      createCustomFieldDefinition(input: {ownerType:PROJECT, key:"budget", name:"Budget", type:INTEGER, writeRoles:[OWNER]}) { id readRoles writeRoles }
    }`,
      ownerScope,
    );
    expectNoGraphQLErrors(definition);
    const field = definition.body.data.createCustomFieldDefinition;
    expect(field).toMatchObject({ readRoles: null, writeRoles: ['OWNER'] });
    const create =
      'mutation {createProject(input:{name:"Budget project",customFields:[{key:"budget",value:"5"}]}){id}}';
    const deniedCreate = await gql(create, memberScope);
    expect(deniedCreate.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const created = await gql(create, ownerScope);
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const variables = { id };
    const read =
      'query($id:ID!){project(id:$id){name customField(key:"budget"){jsonValue}}}';
    expect(
      (await gql(read, { ...memberScope, variables })).body.data.project
        .customField.jsonValue,
    ).toBe(5);
    const deniedEdit = await gql(
      'mutation($id:ID!){updateProject(id:$id,input:{name:"Incorrect",customFields:[{key:"budget",value:null}]}){id}}',
      { ...memberScope, variables },
    );
    expect(deniedEdit.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const update =
      'mutation($input:UpdateCustomFieldDefinitionInput!){updateCustomFieldDefinition(input:$input){id}}';
    const invalid = await gql(update, {
      ...ownerScope,
      variables: { input: { id: field.id, readRoles: [] } },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const locked = await gql(update, {
      ...ownerScope,
      variables: { input: { id: field.id, readRoles: [], writeRoles: [] } },
    });
    expectNoGraphQLErrors(locked);
    const hidden = await gql(read, { ...ownerScope, variables });
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data.project).toEqual({
      name: 'Budget project',
      customField: null,
    });
  });

  it('returns only registered workspace roles for persisted custom field definitions', async () => {
    const owner = await createAuthenticatedUser('Role catalog owner');
    const workspace = await createWorkspace(owner, 'Role catalog');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, key:"budget", name:"Budget", type:INTEGER}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.createCustomFieldDefinition.id as string;
    // Simulate a persisted policy from a deployment that registered finance.
    await ctx.migrationOrm.em.execute(
      "update custom_field_definition set read_roles = array['finance', 'owner'], write_roles = array['finance'] where id = ?",
      [id],
    );
    const result = await gql(
      'query($id:ID!) { customFieldDefinition(id:$id) { readRoles writeRoles } customFieldDefinitions(ownerType:PROJECT, first:10) { edges { node { readRoles writeRoles } } } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(result);
    const policy = { readRoles: ['OWNER'], writeRoles: [] };
    expect(result.body.data).toEqual({
      customFieldDefinition: policy,
      customFieldDefinitions: { edges: [{ node: policy }] },
    });
  });

  it('enforces the custom field list item count through GraphQL', async () => {
    const user = await createAuthenticatedUser('Custom field list size');
    const workspace = await createWorkspace(user, 'Custom field list size');
    const scope = { cookies: user.cookies, workspaceId: workspace.id };
    const definition = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, type:TEXT_LIST, key:"notes", name:"Notes"}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(definition);
    const values = Array.from({ length: 128 }, (_, index) => String(index));
    const create = () =>
      gql(
        'mutation($input: CreateProjectInput!) { createProject(input:$input) { id } }',
        {
          ...scope,
          variables: {
            input: {
              name: 'Large list',
              customFields: [{ key: 'notes', value: JSON.stringify(values) }],
            },
          },
        },
      );
    expectNoGraphQLErrors(await create());
    values.push('extra');
    const rejected = await create();
    expect(rejected.body.errors?.[0].message).toContain(
      'Invalid text_list value',
    );
  });

  it('stores JSON up to 32 levels and preserves the value when a deeper update fails', async () => {
    const user = await createAuthenticatedUser('JSON field owner');
    const workspace = await createWorkspace(user, 'JSON fields');
    const scope = { cookies: user.cookies, workspaceId: workspace.id };
    expectNoGraphQLErrors(
      await gql(
        'mutation { createCustomFieldDefinition(input: { ownerType: PROJECT, key: "data", name: "Data", type: JSON }) { id } }',
        scope,
      ),
    );
    let nested: unknown = 1;
    for (let level = 0; level < 32; level++) {
      nested = level % 2 === 0 ? [nested] : { child: nested };
    }
    const created = await gql(
      'mutation($input:CreateProjectInput!){createProject(input:$input){id}}',
      {
        ...scope,
        variables: {
          input: {
            name: 'JSON project',
            customFields: [{ key: 'data', value: JSON.stringify(nested) }],
          },
        },
      },
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const update =
      'mutation($id:ID!, $value:String!){updateProject(id:$id,input:{customFields:[{key:"data",value:$value}]}){customField(key:"data"){jsonValue}}}';
    const rejected = await gql(update, {
      ...scope,
      variables: { id, value: JSON.stringify([nested]) },
    });
    expect(rejected.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining('JSON nesting exceeds 32 levels'),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const rounded = await gql(update, {
      ...scope,
      variables: { id, value: '{"count":9007199254740993}' },
    });
    expect(rounded.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining('JSON number loses precision'),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const read = await gql(
      'query($id:ID!){project(id:$id){customField(key:"data"){jsonValue}}}',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(read);
    expect(read.body.data.project.customField.jsonValue).toEqual(nested);

    const updated = await gql(update, {
      ...scope,
      variables: { id, value: JSON.stringify('hello') },
    });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateProject.customField.jsonValue).toBe('hello');
  });

  it('isolates custom fields by workspace and owner type and applies patches atomically', async () => {
    const user = await createAuthenticatedUser('Custom field owner');
    const alpha = await createWorkspace(user, 'Custom fields alpha');
    const beta = await createWorkspace(user, 'Custom fields beta');
    const scope = { cookies: user.cookies, workspaceId: alpha.id };
    const run = (
      query: string,
      variables: Record<string, unknown>,
      workspaceId = alpha.id,
    ) => gql(query, { ...scope, workspaceId, variables });
    const define = async (ownerType: string, type: string) => {
      const result = await run(
        'mutation($input: CreateCustomFieldDefinitionInput!) { createCustomFieldDefinition(input:$input) { id ownerType } }',
        {
          input: {
            ownerType,
            key: 'estimate',
            name: 'Estimate',
            type,
            validations: { required: true },
          },
        },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.data.createCustomFieldDefinition.ownerType).toBe(
        ownerType,
      );
      return result.body.data.createCustomFieldDefinition.id as string;
    };
    const issueDefinition = await define('ISSUE', 'INTEGER');
    const projectDefinition = await define('PROJECT', 'TEXT');
    const listDefinitions =
      'query($filter: CustomFieldDefinitionFilter!) { customFieldDefinitions(ownerType: ISSUE, first: 10, filter: $filter) { edges { node { id ownerType } } } }';
    const since = '2000-01-01T00:00:00Z';
    const listed = await run(listDefinitions, {
      filter: {
        key: 'estimate',
        type: 'integer',
        created_at: { $gte: since },
        updated_at: { $gte: since },
      },
    });
    expectNoGraphQLErrors(listed);
    expect(listed.body.data.customFieldDefinitions.edges).toEqual([
      { node: { id: issueDefinition, ownerType: 'ISSUE' } },
    ]);
    for (const field of ['created_at', 'updated_at']) {
      const older = await run(listDefinitions, {
        filter: { [field]: { $lt: since } },
      });
      expectNoGraphQLErrors(older);
      expect(older.body.data.customFieldDefinitions.edges).toEqual([]);
    }
    expect(
      (
        await run(
          '{ customFieldDefinitions(ownerType: FILE, first: 1) { edges { node { id } } } }',
          {},
        )
      ).body.errors,
    ).toBeDefined();
    const [status] = await workspaceIssueStatuses(scope);
    const createProject =
      'mutation($input: CreateProjectInput!) { createProject(input:$input) { id customField(key:"estimate") { jsonValue } } }';
    expect(
      (await run(createProject, { input: { name: 'Missing required' } })).body
        .errors,
    ).toBeDefined();
    const project = await run(createProject, {
      input: {
        name: 'Sized project',
        customFields: [{ definitionId: projectDefinition, value: 'large' }],
      },
    });
    expectNoGraphQLErrors(project);
    expect(project.body.data.createProject.customField.jsonValue).toBe('large');
    const issue = await run(
      'mutation($input: CreateIssueInput!) { createIssue(input:$input) { id customFields(keys:["missing","estimate"]) { key jsonValue } } }',
      {
        input: {
          title: 'Sized issue',
          statusId: status.id,
          priority: 0,
          customFields: [{ key: 'estimate', value: '5' }],
        },
      },
    );
    expectNoGraphQLErrors(issue);
    expect(issue.body.data.createIssue.customFields).toEqual([
      null,
      { key: 'estimate', jsonValue: 5 },
    ]);
    const ownerId = issue.body.data.createIssue.id as string;
    const updateIssue =
      'mutation($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id title } }';
    const updateProject =
      'mutation($id: ID!, $input: UpdateProjectInput!) { updateProject(id: $id, input: $input) { id name customField(key:"estimate") { jsonValue } } }';
    const projectId = project.body.data.createProject.id as string;
    const editProject = await run(updateProject, {
      id: projectId,
      input: {
        name: 'Resized project',
        customFields: [{ key: 'estimate', value: 'small' }],
      },
    });
    expectNoGraphQLErrors(editProject);
    expect(editProject.body.data.updateProject).toMatchObject({
      name: 'Resized project',
      customField: { jsonValue: 'small' },
    });
    const rejectedEdit = await run(updateProject, {
      id: projectId,
      input: {
        name: 'Should roll back',
        customFields: [{ key: 'estimate', value: 'two\nlines' }],
      },
    });
    expect(rejectedEdit.body.errors?.[0].message).toContain(
      'Invalid text value',
    );
    expectNoGraphQLErrors(
      await run(updateProject, {
        id: projectId,
        input: { description: 'Ordinary edit' },
      }),
    );
    const persistedProject = await run(updateProject, {
      id: projectId,
      input: { customFields: [] },
    });
    expectNoGraphQLErrors(persistedProject);
    expect(persistedProject.body.data.updateProject).toMatchObject({
      name: 'Resized project',
      customField: { jsonValue: 'small' },
    });
    const patch = (
      definitionId: string,
      value: unknown,
      workspaceId = alpha.id,
    ) =>
      run(
        updateIssue,
        { id: ownerId, input: { customFields: [{ definitionId, value }] } },
        workspaceId,
      );
    expectGraphQLError(await patch(projectDefinition, 'bad'));
    expectGraphQLError(await patch(issueDefinition, '6', beta.id));
    expectGraphQLError(await patch(issueDefinition, 'six'));
    // Definition IDs are opaque. Use the exact string returned by the API.
    const alternateCase = issueDefinition.toUpperCase();
    if (alternateCase !== issueDefinition) {
      expectGraphQLError(await patch(alternateCase, '6'));
    }
    const updated = await patch(issueDefinition, '6');
    expectNoGraphQLErrors(updated);
    // GraphQL executes top-level mutation fields serially in the same request.
    const renamed = await run(
      `mutation($issue: ID!, $definition: ID!) {
        before: updateIssue(id: $issue, input: {}) {
          customFields(keys: ["estimate", "points"]) { jsonValue }
        }
        updateCustomFieldDefinition(input: { id: $definition, key: "points" }) { key }
        after: updateIssue(id: $issue, input: {}) {
          customFields(keys: ["estimate", "points", "points"]) { jsonValue }
        }
      }`,
      { issue: ownerId, definition: issueDefinition },
    );
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.before.customFields).toEqual([
      { jsonValue: 6 },
      null,
    ]);
    expect(renamed.body.data.after.customFields).toEqual([
      null,
      { jsonValue: 6 },
      { jsonValue: 6 },
    ]);
    const noteDefinition = await run(
      'mutation($input: CreateCustomFieldDefinitionInput!) { createCustomFieldDefinition(input:$input) { id } }',
      {
        input: {
          ownerType: 'ISSUE',
          type: 'TEXT',
          name: 'Team note',
          key: 'team_note',
        },
      },
    );
    expectNoGraphQLErrors(noteDefinition);
    const noteId = noteDefinition.body.data.createCustomFieldDefinition
      .id as string;
    const invalidBatch = await run(updateIssue, {
      id: ownerId,
      input: {
        title: 'Should roll back',
        customFields: [
          { definitionId: noteId, value: 'note' },
          { definitionId: issueDefinition, value: 'invalid number' },
        ],
      },
    });
    expectGraphQLError(invalidBatch);
    const unchanged = await run(
      'query($id: ID!) { issue(id: $id) { title } }',
      { id: ownerId },
    );
    expectNoGraphQLErrors(unchanged);
    expect(unchanged.body.data.issue.title).toBe('Sized issue');
    const [writeNote, writePoints] = await Promise.all([
      run(updateIssue, {
        id: ownerId,
        input: {
          customFields: [{ definitionId: noteId, value: 'note' }],
        },
      }),
      patch(issueDefinition, '7'),
    ]);
    expectNoGraphQLErrors(writeNote);
    expectNoGraphQLErrors(writePoints);
    expect(
      await ctx.migrationOrm.em.execute(
        'select custom_fields from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ custom_fields: { [issueDefinition]: 7, [noteId]: 'note' } }]);
    const editor = await createWorkspaceApiKey(user, alpha.id, {
      name: 'Custom field editor',
      memberId: null,
      permissions: ['ISSUE__READ', 'ISSUE__WRITE'],
    });
    const clearNote = await gql(updateIssue, {
      workspaceId: alpha.id,
      bearerToken: editor.apiKey,
      variables: {
        id: ownerId,
        input: {
          customFields: [{ definitionId: noteId, value: null }],
        },
      },
    });
    expectNoGraphQLErrors(clearNote);
    expect(
      await ctx.migrationOrm.em.execute(
        'select last_modified_by_id from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ last_modified_by_id: editor.memberId }]);
    expectNoGraphQLErrors(await patch(noteId, 'note'));
    const remove = await run(
      'mutation($id:ID!) { deleteCustomFieldDefinition(id:$id) }',
      { id: noteId },
    );
    expectNoGraphQLErrors(remove);
    expectNoGraphQLErrors(
      await run('mutation($id: ID!) { archiveIssue(id: $id) { id } }', {
        id: ownerId,
      }),
    );
    const archivedEdit = await patch(issueDefinition, '8');
    expectGraphQLError(archivedEdit);
    expect(archivedEdit.body.errors[0].message).toContain('Restore this issue');
    expectNoGraphQLErrors(
      await run('mutation($id: ID!) { deleteProject(id: $id) }', {
        id: projectId,
      }),
    );
    const deletedEdit = await run(updateProject, {
      id: projectId,
      input: { customFields: [{ key: 'estimate', value: 'changed' }] },
    });
    expectGraphQLError(deletedEdit);
    expect(deletedEdit.body.errors[0].message).toContain(
      'Restore this project',
    );
    const removeProjectField = await run(
      'mutation($id:ID!) { deleteCustomFieldDefinition(id:$id) }',
      { id: projectDefinition },
    );
    expectNoGraphQLErrors(removeProjectField);
    const replacement = await define('PROJECT', 'TEXT');
    expect(replacement).not.toBe(projectDefinition);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from custom_field_definition where id = ? and deleted_at is not null',
        [projectDefinition],
      ),
    ).toEqual([{ id: projectDefinition }]);
    await runRetentionSchedules([
      'CustomFieldRetentionScheduler.purgeDeletedFieldValues',
    ]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from custom_field_definition where id in (?, ?)',
        [projectDefinition, replacement],
      ),
    ).toEqual([{ id: replacement }]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select custom_fields from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ custom_fields: { [issueDefinition]: 7 } }]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select custom_fields from project where id = ?',
        [projectId],
      ),
    ).toEqual([{ custom_fields: {} }]);

    // Scheduled cleanup must not be attributed to the member restoring the owner.
    for (const [mutation, id] of [
      ['unarchiveIssue', ownerId],
      ['unarchiveProject', projectId],
    ] as const) {
      const restored = await run(
        `mutation($id: ID!) {
          ${mutation}(id: $id) {
            history(first: 1) { edges { node { changedFields } } }
          }
        }`,
        { id },
      );
      expectNoGraphQLErrors(restored);
      const { changedFields } =
        restored.body.data[mutation].history.edges[0].node;
      expect(changedFields).toContain(
        mutation === 'unarchiveIssue' ? 'archivedAt' : 'trashedAt',
      );
      expect(changedFields).not.toContain('customFields');
    }
  });
});
