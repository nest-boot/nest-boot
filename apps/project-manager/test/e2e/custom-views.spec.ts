import { extname } from 'node:path';

import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace custom views (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createUserApiKey,
    createWorkspace,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);

  it('lets readers manage their private views without granting sharing rights', async () => {
    const owner = await createAuthenticatedUser('View owner');
    const workspace = await createWorkspace(owner, 'Saved views');
    const { apiKey } = await createUserApiKey(owner, {
      name: 'View reader',
      permissions: ['PROJECT__READ'],
    });
    const scope = { bearerToken: apiKey, workspaceId: workspace.id };
    const created = await gql(
      'mutation { workspaceCustomViewCreate(input: { resourceType: PROJECT, name: "Mine", definition: { columns: ["description","status"] } }) { id shared definition { columns } } }',
      scope,
    );
    expect(
      created.body.data?.workspaceCustomViewCreate.shared,
      created.text,
    ).toBe(false);
    expect(
      created.body.data.workspaceCustomViewCreate.definition.columns,
    ).toEqual(['description', 'status']);
    const id = created.body.data.workspaceCustomViewCreate.id;
    const reader = { ...scope, variables: { id } };
    const updated = await gql(
      'mutation($id: ID!) { workspaceCustomViewUpdate(input: { id: $id, name: "Updated" }) { name definition { columns } } }',
      reader,
    );
    expect(updated.body.data?.workspaceCustomViewUpdate.name).toBe('Updated');
    expect(
      updated.body.data.workspaceCustomViewUpdate.definition.columns,
    ).toEqual(['description', 'status']);
    for (const columns of [['status', 'status'], [' ']]) {
      const rejected = await gql(
        'mutation($id: ID!, $columns: [String!]!) { workspaceCustomViewUpdate(input: { id: $id, definition: { columns: $columns } }) { id } }',
        { ...scope, variables: { id, columns } },
      );
      expect(rejected.body.errors?.length, rejected.text).toBeGreaterThan(0);
    }
    const cleared = await gql(
      'mutation($id: ID!) { workspaceCustomViewUpdate(input: { id: $id, definition: { columns: [] } }) { definition { columns } } }',
      reader,
    );
    expect(
      cleared.body.data?.workspaceCustomViewUpdate.definition.columns,
    ).toEqual([]);
    const denied = await gql(
      'mutation($id: ID!) { workspaceCustomViewUpdate(input: { id: $id, shared: true }) { shared } }',
      reader,
    );
    expect(denied.body.errors?.[0]?.extensions.code, denied.text).toBe(
      'FORBIDDEN',
    );
    const deleted = await gql(
      'mutation($id: ID!) { workspaceCustomViewDelete(id: $id) }',
      reader,
    );
    expect(deleted.body.data?.workspaceCustomViewDelete).toBe(id);
  });

  it('isolates skills and triage from issue views and validates their definitions', async () => {
    const owner = await createAuthenticatedUser('Inbox owner');
    const workspace = await createWorkspace(owner, 'Separate views');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const create = (resourceType: string, filter: Record<string, unknown>) =>
      gql(
        'mutation($input: WorkspaceCustomViewCreateInput!) { workspaceCustomViewCreate(input: $input) { id resourceType definition { filter } } }',
        {
          ...scope,
          variables: {
            input: { resourceType, name: 'Mine', definition: { filter } },
          },
        },
      );
    for (const [resource, filter] of [
      ['AGENT_SKILL', { name: 'checklist' }],
      ['TRIAGE', { snoozed: true, priority: { $in: [0] } }],
    ] as const) {
      const result = await create(resource, filter);
      expectNoGraphQLErrors(result);
      expect(result.body.data.workspaceCustomViewCreate).toMatchObject({
        resourceType: resource,
        definition: { filter },
      });
      const rejected = await create(resource, { archived_at: { $ne: null } });
      expect(rejected.body.errors?.length).toBeGreaterThan(0);
    }
    const issues = await gql(
      'query { workspaceCustomViews(resourceType: ISSUE, first: 10) { edges { node { id } } } }',
      scope,
    );
    expectNoGraphQLErrors(issues);
    expect(issues.body.data.workspaceCustomViews.edges).toEqual([]);
  });

  it('applies an Issue view to root lists, counts and project issues, preserving project scope and filter costs', async () => {
    const owner = await createAuthenticatedUser('Issue views');
    const home = await createWorkspace(owner, 'Issue views');
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    const save = async (definition: Record<string, unknown>) => {
      const result = await gql(
        'mutation($input: WorkspaceCustomViewCreateInput!) { workspaceCustomViewCreate(input: $input) { id } }',
        {
          ...scope,
          variables: {
            input: { resourceType: 'ISSUE', name: 'Saved', definition },
          },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.workspaceCustomViewCreate.id as string;
    };
    const savedFilter = { priority: { $in: [1, 2] } };
    const requestFilter = { priority: { $gt: 0 } };
    const viewId = await save({
      query: 'priority:1 OR priority:2',
      filter: savedFilter,
      columns: ['status', 'project'],
    });
    const saved = await gql(
      'query ($id: ID!, $filter: IssueFilter!) { issues(first: 3, customViewId: $id, query: "priority:2", filter: $filter) { edges { node { id } } } issuesCount(customViewId: $id, query: "priority:2", filter: $filter) { count } }',
      { ...scope, variables: { id: viewId, filter: requestFilter } },
    );
    expectNoGraphQLErrors(saved);
    const direct = await gql(
      'query ($filter: IssueFilter!) { issues(first: 3, query: "(priority:1 OR priority:2) AND priority:2", filter: $filter) { edges { node { id } } } issuesCount(query: "(priority:1 OR priority:2) AND priority:2", filter: $filter) { count } }',
      {
        ...scope,
        variables: { filter: { $and: [savedFilter, requestFilter] } },
      },
    );
    expectNoGraphQLErrors(direct);
    expect(saved.body.data).toEqual(direct.body.data);
    expect(saved.body.extensions.cost.requestedQueryCost).toBe(
      direct.body.extensions.cost.requestedQueryCost,
    );
    expect(saved.body.extensions.cost.actualQueryCost).toBe(
      direct.body.extensions.cost.actualQueryCost,
    );
    const projects = await gql(
      'mutation { a: projectCreate(input: { name: "A" }) { id } b: projectCreate(input: { name: "B" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(projects);
    const projectId: string = projects.body.data.a.id;
    const [status] = await workspaceIssueStatuses(scope);
    const createIssue = async (project: string, priority: number) => {
      const result = await gql(
        'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
        {
          ...scope,
          variables: {
            input: {
              title: 'Nested view',
              statusId: status.id,
              projectId: project,
              priority,
            },
          },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.issueCreate.id as string;
    };
    const match = await createIssue(projectId, 2);
    await createIssue(projectId, 3);
    await createIssue(projects.body.data.b.id, 2);
    const nested = await gql(
      'query ($project: ID!, $view: ID!) { project(id: $project) { issues(first: 3, customViewId: $view) { edges { node { id } } } } }',
      { ...scope, variables: { project: projectId, view: viewId } },
    );
    const explicit = await gql(
      'query ($project: ID!, $filter: IssueFilter!) { project(id: $project) { issues(first: 3, query: "priority:1 OR priority:2", filter: $filter) { edges { node { id } } } } }',
      { ...scope, variables: { project: projectId, filter: savedFilter } },
    );
    expectNoGraphQLErrors(nested);
    expectNoGraphQLErrors(explicit);
    expect(nested.body.data).toEqual({
      project: { issues: { edges: [{ node: { id: match } }] } },
    });
    expect(nested.body.data).toEqual(explicit.body.data);
    expect(nested.body.extensions.cost).toMatchObject({
      requestedQueryCost: explicit.body.extensions.cost.requestedQueryCost,
      actualQueryCost: explicit.body.extensions.cost.actualQueryCost,
    });
    // The request filter fits by itself. Combining it with the view exceeds maxDepth.
    let deep: Record<string, unknown> = requestFilter;
    for (let depth = 0; depth < 5; depth++) {
      deep = { $and: [deep] };
    }
    const rejected = await gql(
      'query ($id: ID!, $filter: IssueFilter!) { __typename issuesCount(customViewId: $id, filter: $filter) { count } }',
      { ...scope, variables: { id: viewId, filter: deep } },
    );
    expect(rejected.status).toBe(400);
    expect(rejected.body).not.toHaveProperty('data');
    expect(rejected.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining('resulting filter'),
      extensions: { code: 'BAD_USER_INPUT' },
    });

    // IssueService validates database bounds after the view has expanded successfully.
    const invalid = await save({ filter: { priority: 2147483648 } });
    const fieldError = await gql(
      'query ($id: ID!) { issuesCount(customViewId: $id) { count } }',
      { ...scope, variables: { id: invalid } },
    );
    expect(fieldError.status).toBe(200);
    expect(fieldError.body.errors?.[0]).toMatchObject({
      path: ['issuesCount'],
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it('uses a Project view to filter the list and count independently of pagination', async () => {
    const owner = await createAuthenticatedUser('Project views');
    const workspace = await createWorkspace(owner, 'Project views');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const created = await gql(
      `mutation {
        alpha: projectCreate(input: { name: "Alpha", priority: 1 }) { id }
        beta: projectCreate(input: { name: "Beta", priority: 1 }) { id }
        other: projectCreate(input: { name: "Gamma", priority: 2 }) { id }
        view: workspaceCustomViewCreate(input: {
          resourceType: PROJECT
          name: "Priority one"
          definition: { filter: { priority: 1 }, orderBy: { field: "NAME", direction: DESC } }
        }) { id resourceType }
      }`,
      scope,
    );
    expectNoGraphQLErrors(created);
    const { view, beta } = created.body.data;
    expect(view.resourceType).toBe('PROJECT');
    const result = await gql(
      `query ($view: ID!) {
        projects(first: 1, customViewId: $view) { edges { node { id } } pageInfo { hasNextPage } }
        projectsCount(customViewId: $view) { count }
      }`,
      { ...scope, variables: { view: view.id } },
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data).toEqual({
      projects: {
        edges: [{ node: { id: beta.id } }],
        pageInfo: { hasNextPage: true },
      },
      projectsCount: { count: 2 },
    });

    for (const id of [view.id, uuidv7(), 'invalid']) {
      const invalid = await gql(
        'query ($view: ID!) { __typename issuesCount(customViewId: $view) { count } }',
        { ...scope, variables: { view: id } },
      );
      expect(invalid.status).toBe(400);
      expect(invalid.body).not.toHaveProperty('data');
      expect(invalid.body.errors[0].extensions).toEqual({
        code: 'BAD_USER_INPUT',
      });
    }
  });

  it('applies one file view to the workspace library and the files referenced by an issue', async () => {
    const owner = await createAuthenticatedUser('File views');
    const workspace = await createWorkspace(owner, 'File views');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [status] = await workspaceIssueStatuses(scope);
    const readyImage = async (filename: string, mimeType: string) => {
      const id = uuidv7();
      const key = `files/2026/01/01/${id}${extname(filename)}`;
      await ctx.migrationOrm.em.execute(
        "insert into file (kind, id, workspace_id, status, filename, mime_type, size, storage_key) values ('workspace', ?, ?, 'READY', ?, ?, 1, ?)",
        [id, workspace.id, filename, mimeType, key],
      );
      return { id, markdown: `![${filename}](/files/${key})` };
    };
    const attached = await readyImage('attached.png', 'image/png');
    const otherType = await readyImage('attached.jpg', 'image/jpeg');
    const standalone = await readyImage('standalone.png', 'image/png');

    const setup = await gql(
      `mutation ($input: IssueCreateInput!) {
        issueCreate(input: $input) { id }
        workspaceCustomViewCreate(input: {
          resourceType: WORKSPACE_FILE
          name: "PNG files"
          definition: { filter: { mime_type: "image/png" }, orderBy: { field: "FILENAME", direction: ASC } }
        }) { id }
      }`,
      {
        ...scope,
        variables: {
          input: {
            title: 'Screenshots',
            statusId: status.id,
            description: [attached.markdown, otherType.markdown].join('\n\n'),
          },
        },
      },
    );
    expectNoGraphQLErrors(setup);
    const result = await gql(
      `query ($issue: ID!, $view: ID!) {
        currentWorkspace {
          files(first: 10, customViewId: $view) { edges { node { id } } }
        }
        issue(id: $issue) {
          descriptionFiles(first: 10, customViewId: $view) { edges { node { id } } }
          allDescriptionFiles: descriptionFiles(first: 10, filter: { used: true }) { edges { node { id } } }
          unused: descriptionFiles(first: 10, query: "used:false") { edges { node { id } } }
        }
      }`,
      {
        ...scope,
        variables: {
          issue: setup.body.data.issueCreate.id,
          view: setup.body.data.workspaceCustomViewCreate.id,
        },
      },
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data.currentWorkspace.files.edges).toEqual([
      { node: { id: attached.id } },
      { node: { id: standalone.id } },
    ]);
    expect(result.body.data.issue.descriptionFiles.edges).toEqual([
      { node: { id: attached.id } },
    ]);
    expect(result.body.data.issue.unused.edges).toEqual([]);
    expect(result.body.data.issue.allDescriptionFiles.edges).toHaveLength(2);
    expect(result.body.data.issue.allDescriptionFiles.edges).toContainEqual({
      node: { id: otherType.id },
    });
  });
});
