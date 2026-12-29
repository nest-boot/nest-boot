import { AuthAbility, Workspace } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Projects and issue statuses (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    addWorkspaceMember,
  } = createWorkspaceAuthHelpers(ctx);

  it('counts active issues and projects independently for each workflow status', async () => {
    const owner = await createAuthenticatedUser('Workflow owner');
    const workspace = await createWorkspace(owner, 'Workflow counts');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const created = await gql(
      `mutation {
        first: issueCreate(input: {title: "First"}) { id }
        second: issueCreate(input: {title: "Second"}) { id }
        project: projectCreate(input: {name: "Project"}) { id }
      }`,
      scope,
    );
    expectNoGraphQLErrors(created);
    /**
     * Reads both sets of counts in one workspace request.
     * @returns The status connections with their usage counts.
     */
    async function counts() {
      const result = await gql(
        `query {
          selectedWorkspace {
            issueStatuses(first: 2) { edges { node { type issuesCount { count precision } } } }
            projectStatuses(first: 2) { edges { node { type projectsCount { count precision } } } }
          }
        }`,
        scope,
      );
      expectNoGraphQLErrors(result);
      return result.body.data.selectedWorkspace;
    }
    const before = await counts();
    expect(before.issueStatuses.edges[0].node).toEqual({
      type: 'BACKLOG',
      issuesCount: { count: 2, precision: 'EXACT' },
    });
    expect(before.projectStatuses.edges[0].node).toEqual({
      type: 'BACKLOG',
      projectsCount: { count: 1, precision: 'EXACT' },
    });
    expect(before.issueStatuses.edges[1].node.issuesCount.count).toBe(0);
    expect(before.projectStatuses.edges[1].node.projectsCount.count).toBe(0);
    const archived = await gql(
      `mutation ($issue: ID!, $project: ID!) {
        issueArchive(id:$issue) { id }
        projectArchive(id:$project) { id }
      }`,
      {
        ...scope,
        variables: {
          issue: created.body.data.first.id,
          project: created.body.data.project.id,
        },
      },
    );
    expectNoGraphQLErrors(archived);
    const after = await counts();
    expect(after.issueStatuses.edges[0].node.issuesCount.count).toBe(1);
    expect(after.projectStatuses.edges[0].node.projectsCount.count).toBe(0);
  });

  it('checks conditional create permissions on each new issue and project when custom fields are omitted', async () => {
    const owner = await createAuthenticatedUser('Conditional creator');
    const workspace = Object.assign(
      new Workspace(),
      await createWorkspace(owner, 'Conditional creates'),
    );
    const [status] = await workspaceIssueStatuses({
      cookies: owner.cookies,
      workspaceId: workspace.id,
    });
    const app = await ctx.startWorker();
    const issues = app.get(IssueService);
    const projects = app.get(ProjectService);

    await RequestContext.run(
      async (request) => {
        request.set(Workspace, workspace);
        request.set(
          AuthAbility,
          new AuthAbility([
            {
              action: 'create',
              subject: [Issue, Project],
              conditions: { priority: 1 },
            },
          ]),
        );
        const createIssue = (priority: number) =>
          issues.createIssue(workspace, {
            title: 'Conditional issue',
            statusId: status.id,
            priority,
          });
        const createProject = (priority: number) =>
          projects.create(workspace, { name: 'Conditional project', priority });

        await expect(createIssue(2)).rejects.toMatchObject({ status: 403 });
        await expect(createProject(2)).rejects.toMatchObject({ status: 403 });
        await expect(createIssue(1)).resolves.toMatchObject({ priority: 1 });
        await expect(createProject(1)).resolves.toMatchObject({ priority: 1 });
      },
      { type: 'test' },
    );
  });

  it('sets and clears project and issue priorities while preserving zero', async () => {
    const owner = await createAuthenticatedUser('Priority owner');
    const workspace = await createWorkspace(owner, 'Priorities');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [{ id: statusId }] = await workspaceIssueStatuses(scope);
    const create = await gql(
      `mutation ($statusId: ID!) {
        unset: projectCreate(input: { name: "Unset" }) { id priority }
        urgent: projectCreate(input: { name: "Urgent", priority: 0 }) { id priority }
        issue: issueCreate(input: { title: "Urgent", statusId: $statusId, priority: 0 }) { id priority }
      }`,
      { ...scope, variables: { statusId } },
    );
    expectNoGraphQLErrors(create);
    const { unset, urgent, issue } = create.body.data;
    expect([unset.priority, urgent.priority, issue.priority]).toEqual([
      null,
      0,
      0,
    ]);

    const sorted = await gql(
      'query { projects(first: 10, orderBy: { field: PRIORITY, direction: ASC }) { edges { node { id } } } }',
      scope,
    );
    expectNoGraphQLErrors(sorted);
    expect(sorted.body.data.projects.edges).toEqual([
      { node: { id: urgent.id } },
      { node: { id: unset.id } },
    ]);

    const clear = await gql(
      `mutation ($projectId: ID!, $issueId: ID!) {
        project: projectUpdate(id: $projectId, input: { priority: null }) { priority }
        issue: issueUpdate(id: $issueId, input: { priority: null }) { priority }
      }`,
      { ...scope, variables: { projectId: urgent.id, issueId: issue.id } },
    );
    expectNoGraphQLErrors(clear);
    expect(clear.body.data).toEqual({
      project: { priority: null },
      issue: { priority: null },
    });
    const invalid = await gql(
      'mutation { projectCreate(input: { name: "Invalid", priority: 4 }) { id } }',
      scope,
    );
    expect(invalid.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');

    for (const request of [
      'query { projects(first: 1, filter: { priority: 1.5 }) { edges { node { id } } } }',
      'query { projectsCount(query: "priority:2147483648") { count } }',
    ]) {
      const invalidFilter = await gql(request, scope);
      expect(invalidFilter.body.errors?.[0]?.extensions?.code).toBe(
        'BAD_USER_INPUT',
      );
    }
  });

  it('records nullable workspace member audit fields for issues and projects', async () => {
    const owner = await createAuthenticatedUser('Audit owner');
    const contributor = await createAuthenticatedUser('Audit contributor');
    const workspace = await createWorkspace(owner, 'Audit workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      contributor.email,
    );
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const contributorScope = {
      cookies: contributor.cookies,
      workspaceId: workspace.id,
    };
    const audit = 'createdBy { id } lastModifiedBy { id }';
    const [{ id: statusId }] = await workspaceIssueStatuses(contributorScope);
    const currentMember = await gql(
      'query { currentWorkspaceMember { id } }',
      ownerScope,
    );
    expectNoGraphQLErrors(currentMember);
    const ownerId = currentMember.body.data.currentWorkspaceMember.id as string;
    const initialAudit = {
      createdBy: { id: member.id },
      lastModifiedBy: { id: member.id },
    };
    const changedAudit = {
      createdBy: { id: member.id },
      lastModifiedBy: { id: ownerId },
    };

    const project = await gql(
      `mutation ($input: ProjectCreateInput!) { projectCreate(input: $input) { id ${audit} } }`,
      {
        ...contributorScope,
        variables: { input: { name: 'Audited project' } },
      },
    );
    expectNoGraphQLErrors(project);
    expect(project.body.data.projectCreate).toMatchObject(initialAudit);
    const projectId = project.body.data.projectCreate.id as string;

    const issue = await gql(
      `mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id ${audit} } }`,
      {
        ...contributorScope,
        variables: {
          input: {
            projectId,
            statusId,
            title: 'Audited issue',
            priority: 0,
          },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    expect(issue.body.data.issueCreate).toMatchObject(initialAudit);
    const issueId = issue.body.data.issueCreate.id as string;
    const edited = await gql(
      `mutation { issueUpdate(id: "${issueId}", input: { title: "Edited issue" }) { ${audit} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.issueUpdate).toEqual(changedAudit);

    const lifecycle = 'archivedAt archivedBy { id } trashedAt trashedBy { id }';
    const archive = `mutation { issueArchive(id: "${issueId}") { ${lifecycle} } }`;
    const archived = await gql(archive, contributorScope);
    expectNoGraphQLErrors(archived);
    expect(archived.body.data.issueArchive).toEqual({
      archivedAt: expect.any(String),
      archivedBy: { id: member.id },
      trashedAt: null,
      trashedBy: null,
    });
    const repeatedArchive = await gql(archive, ownerScope);
    expectNoGraphQLErrors(repeatedArchive);
    expect(repeatedArchive.body.data.issueArchive).toEqual(
      archived.body.data.issueArchive,
    );

    const deleteIssue = `mutation { issueDelete(id: "${issueId}") }`;
    expectNoGraphQLErrors(await gql(deleteIssue, ownerScope));
    expectNoGraphQLErrors(await gql(deleteIssue, contributorScope));
    const readIssue = `query { issue(id: "${issueId}") { ${audit} ${lifecycle} } }`;
    const trashed = await gql(readIssue, ownerScope);
    expectNoGraphQLErrors(trashed);
    expect(trashed.body.data.issue).toEqual({
      ...changedAudit,
      ...archived.body.data.issueArchive,
      trashedAt: expect.any(String),
      trashedBy: { id: ownerId },
    });
    const restoredIssue = await gql(
      `mutation { issueUnarchive(id: "${issueId}") { ${lifecycle} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(restoredIssue);
    expect(restoredIssue.body.data.issueUnarchive).toEqual({
      archivedAt: null,
      archivedBy: null,
      trashedAt: null,
      trashedBy: null,
    });

    const deletion = 'trashedAt trashedBy { id }';
    expectNoGraphQLErrors(
      await gql(`mutation { projectDelete(id: "${projectId}") }`, ownerScope),
    );
    const deleted = await gql(
      `query { project(id: "${projectId}") { ${deletion} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(deleted);
    expect(deleted.body.data.project).toEqual({
      trashedAt: expect.any(String),
      trashedBy: { id: ownerId },
    });
    const restored = await gql(
      `mutation { projectUnarchive(id: "${projectId}") { ${audit} ${deletion} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.projectUnarchive).toEqual({
      ...changedAudit,
      trashedAt: null,
      trashedBy: null,
    });

    expectNoGraphQLErrors(await gql(archive, contributorScope));
    expectNoGraphQLErrors(await gql(deleteIssue, contributorScope));
    const removed = await gql(
      `mutation { workspaceMemberRemove(id: "${member.id}") { id } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(removed);
    const result = await gql(readIssue, ownerScope);
    expectNoGraphQLErrors(result);
    expect(result.body.data.issue).toEqual({
      createdBy: null,
      lastModifiedBy: null,
      archivedAt: expect.any(String),
      archivedBy: null,
      trashedAt: expect.any(String),
      trashedBy: null,
    });
  });

  it('initializes statuses and assigns concurrent issue numbers within the selected workspace', async () => {
    const owner = await createAuthenticatedUser('Workspace issue owner');
    const alphaSlug = 'issue-sequence-alpha';
    const betaSlug = 'issue-sequence-beta';
    const alpha = await createWorkspace(
      owner,
      'Issue sequence alpha',
      alphaSlug,
    );
    await createWorkspace(owner, 'Issue sequence beta', betaSlug);
    const alphaScope = { workspaceId: alpha.id, cookies: owner.cookies };
    const betaScope = { workspaceId: betaSlug, cookies: owner.cookies };
    const [alphaStates, betaStates] = await Promise.all([
      workspaceIssueStatuses(alphaScope),
      workspaceIssueStatuses(betaScope),
    ]);
    const expectedNames = [
      'Backlog',
      'Todo',
      'In progress',
      'Done',
      'Canceled',
      'Duplicate',
    ];
    expect(alphaStates.map(({ name }) => name)).toEqual(expectedNames);
    expect(betaStates.map(({ name }) => name)).toEqual(expectedNames);
    expect(
      new Set([...alphaStates, ...betaStates].map(({ id }) => id)).size,
    ).toBe(12);

    const page = `query ($after: String) {
      selectedWorkspace { issueStatuses(first: 2, after: $after) {
        edges { node { id } } pageInfo { endCursor hasNextPage }
      } }
    }`;
    const first = await gql(page, betaScope);
    expectNoGraphQLErrors(first);
    const statuses = first.body.data.selectedWorkspace.issueStatuses;
    expect(statuses.edges).toEqual(
      betaStates.slice(0, 2).map(({ id }) => ({ node: { id } })),
    );
    expect(statuses.pageInfo.hasNextPage).toBe(true);
    const next = await gql(page, {
      ...betaScope,
      variables: { after: statuses.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(next);
    expect(next.body.data.selectedWorkspace.issueStatuses.edges).toEqual(
      betaStates.slice(2, 4).map(({ id }) => ({ node: { id } })),
    );

    const createIssue = (
      scope: typeof alphaScope,
      statusId: string,
      title: string,
    ) =>
      gql(
        'mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id number title status { id } } }',
        { ...scope, variables: { input: { statusId, title, priority: 0 } } },
      );
    const invalid = await createIssue(
      alphaScope,
      betaStates[0].id,
      'Foreign status',
    );
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const created = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        createIssue(
          { ...alphaScope, workspaceId: n % 2 ? alpha.id : alphaSlug },
          alphaStates[0].id,
          `Alpha issue ${n}`,
        ),
      ),
    );
    created.forEach(expectNoGraphQLErrors);
    expect(
      created
        .map((result) => result.body.data.issueCreate.number as number)
        .sort(),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    const foreign = await createIssue(
      betaScope,
      betaStates[0].id,
      'Beta issue',
    );
    expectNoGraphQLErrors(foreign);
    expect(foreign.body.data.issueCreate.number).toBe(1);
    const id = foreign.body.data.issueCreate.id as string;
    await expect(
      ctx.migrationOrm.em.execute(
        'update issue set status_id = ? where id = ?',
        [alphaStates[0].id, id],
      ),
    ).rejects.toThrow('issue_workspace_status_foreign');
    const list =
      'query { issues(first: 30) { edges { node { title } } } issuesCount { count } }';
    const betaList = await gql(list, betaScope);
    expectNoGraphQLErrors(betaList);
    expect(betaList.body.data).toEqual({
      issues: { edges: [{ node: { title: 'Beta issue' } }] },
      issuesCount: { count: 1 },
    });
    const read = 'query ($id: ID!) { issue(id: $id) { title } }';
    const edit =
      'mutation ($id: ID!) { issueUpdate(id: $id, input: { title: "Updated" }) { title } }';
    for (const workspaceId of [alpha.id, alphaSlug]) {
      for (const operation of [read, edit]) {
        const denied = await gql(operation, {
          ...alphaScope,
          workspaceId,
          variables: { id },
        });
        expect(denied.body.errors[0].extensions.code).toBe('NOT_FOUND');
      }
    }
    const updated = await gql(edit, { ...betaScope, variables: { id } });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.issueUpdate.title).toBe('Updated');
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { issueDelete(id: $id, permanentlyDelete: true) }',
        { ...betaScope, variables: { id } },
      ),
    );
    const nextNumber = await createIssue(
      betaScope,
      betaStates[0].id,
      'New beta issue',
    );
    expectNoGraphQLErrors(nextNumber);
    expect(nextNumber.body.data.issueCreate.number).toBe(2);
  });

  it('restores a deleted project or purges it after 30 days while preserving issues', async () => {
    const owner = await createAuthenticatedUser('Project trash owner');
    const workspace = await createWorkspace(owner, 'Project trash workspace');
    const foreign = await createWorkspace(owner, 'Other trash workspace');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const [{ id: statusId }] = await workspaceIssueStatuses(scope);
    const project = await gql(
      'mutation { projectCreate(input: { name: "Trash project" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(project);
    const id = project.body.data.projectCreate.id as string;
    const issue = await gql(
      'mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: { statusId, projectId: id, title: 'Keep issue', priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    const issueId = issue.body.data.issueCreate.id as string;
    const options = { ...scope, variables: { id } };
    const trash = 'mutation ($id: ID!) { projectDelete(id: $id) }';
    const restore =
      'mutation ($id: ID!) { projectUnarchive(id: $id) { trashedAt issues(first: 1) { edges { node { id } } } } }';
    for (const operation of [trash, restore]) {
      const denied = await gql(operation, {
        ...options,
        workspaceId: foreign.id,
      });
      expect(denied.body.errors[0].extensions.code).toBe('NOT_FOUND');
    }
    expectNoGraphQLErrors(await gql(trash, options));
    const visibility =
      'query ($includeTrashed: Boolean!) { projects(first: 30, includeTrashed: $includeTrashed) { edges { node { id } } } projectsCount(includeTrashed: $includeTrashed) { count } }';
    for (const [includeTrashed, ids] of [
      [false, []],
      [true, [id]],
    ] as const) {
      const result = await gql(visibility, {
        ...scope,
        variables: { includeTrashed },
      });
      expectNoGraphQLErrors(result);
      expect(result.body.data).toEqual({
        projects: { edges: ids.map((item) => ({ node: { id: item } })) },
        projectsCount: { count: ids.length },
      });
    }
    const restored = await gql(restore, options);
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.projectUnarchive).toEqual({
      trashedAt: null,
      issues: { edges: [{ node: { id: issueId } }] },
    });
    expectNoGraphQLErrors(await gql(trash, options));
    await ctx.migrationOrm.em.execute(
      "update project set trashed_at = now() - interval '31 days' where id = ?",
      [id],
    );
    const expired = await gql(restore, options);
    expect(expired.body.errors[0].extensions.code).toBe('CONFLICT');
    await runRetentionSchedules([
      'ProjectRetentionScheduler.purgeDeletedProjects',
    ]);
    const result = await gql(
      'query ($projectId: ID!, $issueId: ID!) { project(id: $projectId) { id } issue(id: $issueId) { title project { id } history(first: 1) { edges { node { projectId changedFields } } } } }',
      { ...scope, variables: { projectId: id, issueId } },
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data).toEqual({
      project: null,
      issue: {
        title: 'Keep issue',
        project: null,
        history: {
          edges: [{ node: { projectId: null, changedFields: ['project'] } }],
        },
      },
    });
  });
});
