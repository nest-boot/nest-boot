import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  type GraphQLRequestOptions,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

interface Status {
  id: string;
  type: string;
  name: string;
  archivedAt: string | null;
}

describe('Project statuses (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace, addWorkspaceMember } =
    createWorkspaceAuthHelpers(ctx);

  /**
   * Lists statuses visible to the supplied workspace session.
   * @param scope - The authenticated workspace request options.
   * @param includeArchived - Whether to include archived statuses.
   * @returns Statuses in their configured order.
   */
  async function listStatuses(
    scope: GraphQLRequestOptions,
    includeArchived = false,
  ) {
    const response = await gql(
      `query ($includeArchived: Boolean!) {
        selectedWorkspace { projectStatuses(first: 50, includeArchived: $includeArchived) {
          edges { node { id type name archivedAt } }
        } }
      }`,
      { ...scope, variables: { includeArchived } },
    );
    expectNoGraphQLErrors(response);
    return response.body.data.selectedWorkspace.projectStatuses.edges.map(
      ({ node }: { node: Status }) => node,
    ) as Status[];
  }

  it('seeds categories, allows member assignment, and filters projects by status', async () => {
    const owner = await createAuthenticatedUser('Project status owner');
    const member = await createAuthenticatedUser('Project status member');
    const workspace = await createWorkspace(owner, 'Projects with status');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const scope = { cookies: member.cookies, workspaceId: workspace.id };
    const statuses = await listStatuses(scope);
    const [backlog, planned] = statuses;
    expect(statuses.map(({ type }) => type)).toEqual([
      'BACKLOG',
      'PLANNED',
      'STARTED',
      'COMPLETED',
      'CANCELED',
    ]);

    const created = await gql(
      `mutation ($statusId: ID!) {
        default: createProject(input: { name: "Default project" }) { id status { id } }
        planned: createProject(input: { name: "Planned project", statusId: $statusId }) { id status { id } }
      }`,
      { ...scope, variables: { statusId: planned.id } },
    );
    expectNoGraphQLErrors(created);
    const { default: defaultProject, planned: plannedProject } =
      created.body.data;
    expect(defaultProject.status.id).toBe(backlog.id);
    expect(plannedProject.status.id).toBe(planned.id);

    const filtered = await gql(
      `query ($filter: ProjectFilter) {
        projects(first: 10, filter: $filter) { edges { node { id } } }
        projectsCount(filter: { status_type: "PLANNED" }) { count }
      }`,
      { ...scope, variables: { filter: { status_id: planned.id } } },
    );
    expectNoGraphQLErrors(filtered);
    expect(filtered.body.data.projects.edges).toEqual([
      { node: { id: plannedProject.id } },
    ]);
    expect(filtered.body.data.projectsCount.count).toBe(1);

    const updated = await gql(
      `mutation ($id: ID!, $statusId: ID!) {
        updateProject(id: $id, input: { statusId: $statusId }) { status { id } }
      }`,
      { ...scope, variables: { id: defaultProject.id, statusId: planned.id } },
    );
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateProject.status.id).toBe(planned.id);

    const otherWorkspace = await createWorkspace(
      owner,
      'Other project status workspace',
    );
    const [otherStatus] = await listStatuses({
      cookies: owner.cookies,
      workspaceId: otherWorkspace.id,
    });
    const foreign = await gql(
      'mutation ($statusId: ID!) { createProject(input: { name: "Foreign status", statusId: $statusId }) { id } }',
      { ...scope, variables: { statusId: otherStatus.id } },
    );
    expect(foreign.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const denied = await gql(
      'mutation { createProjectStatus(input: { name: "Unauthorized", type: STARTED }) { id } }',
      scope,
    );
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
  });

  it('customizes, reorders, archives and restores statuses without breaking project recovery', async () => {
    const owner = await createAuthenticatedUser('Project status admin');
    const workspace = await createWorkspace(
      owner,
      'Project status configuration',
    );
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [, planned] = await listStatuses(scope);
    const created = await gql(
      `mutation { createProjectStatus(input: { name: "Ready", type: PLANNED, indefinite: true }) { id indefinite } }`,
      scope,
    );
    expectNoGraphQLErrors(created);
    const { id, indefinite } = created.body.data.createProjectStatus;
    expect(indefinite).toBe(true);
    const edited = await gql(
      `mutation ($id: ID!, $beforeId: ID!) {
        moveProjectStatus(id: $id, input: { beforeId: $beforeId }) { id }
        updateProjectStatus(id: $id, input: { name: "Ready for review", color: "#123456", indefinite: false }) { name color indefinite }
      }`,
      { ...scope, variables: { id, beforeId: planned.id } },
    );
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.updateProjectStatus).toEqual({
      name: 'Ready for review',
      color: '#123456',
      indefinite: false,
    });
    expect(
      (await listStatuses(scope))
        .filter((status) => status.type === 'PLANNED')
        .map((status) => status.id),
    ).toEqual([id, planned.id]);

    const project = await gql(
      'mutation ($id: ID!) { createProject(input: { name: "Release", statusId: $id }) { id } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.createProject.id;
    const archiveStatus =
      'mutation ($id: ID!) { archiveProjectStatus(id: $id) { archivedAt } }';
    const occupied = await gql(archiveStatus, { ...scope, variables: { id } });
    expect(occupied.body.errors[0].extensions.code).toBe('CONFLICT');
    const archivedProject = await gql(
      'mutation ($id: ID!) { archiveProject(id: $id) { id } }',
      { ...scope, variables: { id: projectId } },
    );
    expectNoGraphQLErrors(archivedProject);
    const archivedStatus = await gql(archiveStatus, {
      ...scope,
      variables: { id },
    });
    expectNoGraphQLErrors(archivedStatus);
    expect(archivedStatus.body.data.archiveProjectStatus.archivedAt).toEqual(
      expect.any(String),
    );
    expect((await listStatuses(scope)).some((status) => status.id === id)).toBe(
      false,
    );
    expect(
      (await listStatuses(scope, true)).some((status) => status.id === id),
    ).toBe(true);
    const lastInCategory = await gql(archiveStatus, {
      ...scope,
      variables: { id: planned.id },
    });
    expect(lastInCategory.body.errors[0].extensions.code).toBe('CONFLICT');
    const restored = await gql(
      'mutation ($id: ID!) { unarchiveProject(id: $id) { status { id } } }',
      { ...scope, variables: { id: projectId } },
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.unarchiveProject.status.id).toBe(planned.id);
    const restoredStatus = await gql(
      'mutation ($id: ID!) { unarchiveProjectStatus(id: $id) { archivedAt } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(restoredStatus);
    expect(
      restoredStatus.body.data.unarchiveProjectStatus.archivedAt,
    ).toBeNull();
  });
});
