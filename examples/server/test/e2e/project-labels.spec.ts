import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const createLabel = `mutation ($name: String!) {
  createProjectLabel(input: { name: $name, color: "#5e6ad2" }) { id name }
}`;
const setLabels = `mutation ($projectId: ID!, $labelIds: [String!]!) {
  setProjectLabels(input: { projectId: $projectId, labelIds: $labelIds }) { id }
}`;

const listProjects = `query ($filter: ProjectFilter) {
  projects(first: 10, filter: $filter) { edges { node { id labels(first: 10) { edges { node { id } } } } } }
  projectsCount(filter: $filter) { count }
}`;

describe('Project labels (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

  it('keeps project and issue labels independent and filters assigned projects', async () => {
    const owner = await createAuthenticatedUser('Project labels owner');
    const workspace = await createWorkspace(owner, 'Project label workspace');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const labelResult = await gql(createLabel, {
      ...scope,
      variables: { name: 'Platform' },
    });
    expectNoGraphQLErrors(labelResult);
    const labelId = labelResult.body.data.createProjectLabel.id;
    const seeded = await gql(
      `mutation {
        issueLabel: createLabel(input: { name: "Platform", color: "#eab308" }) { id }
        platform: createProject(input: { name: "Platform project" }) { id }
        other: createProject(input: { name: "Other project" }) { id }
      }`,
      scope,
    );
    expectNoGraphQLErrors(seeded);
    const { platform, other, issueLabel } = seeded.body.data;

    const assigned = await gql(setLabels, {
      ...scope,
      variables: { projectId: platform.id, labelIds: [labelId, labelId] },
    });
    expectNoGraphQLErrors(assigned);
    expect(assigned.body.data.setProjectLabels).toEqual([{ id: labelId }]);
    const invalid = await gql(setLabels, {
      ...scope,
      variables: { projectId: platform.id, labelIds: [issueLabel.id] },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const filtered = await gql(listProjects, {
      ...scope,
      variables: { filter: { label_id: labelId } },
    });
    expectNoGraphQLErrors(filtered);
    expect(filtered.body.data.projects.edges).toEqual([
      {
        node: {
          id: platform.id,
          labels: { edges: [{ node: { id: labelId } }] },
        },
      },
    ]);
    expect(filtered.body.data.projectsCount.count).toBe(1);
    const withoutLabel = await gql(listProjects, {
      ...scope,
      variables: { filter: { label_id: { $eq: null } } },
    });
    expectNoGraphQLErrors(withoutLabel);
    expect(withoutLabel.body.data.projects.edges).toEqual([
      { node: { id: other.id, labels: { edges: [] } } },
    ]);

    const updated = await gql(
      `mutation ($id: ID!) {
        updateProjectLabel(id: $id, input: { name: "Infrastructure", description: "Work on shared systems" }) { name description }
      }`,
      { ...scope, variables: { id: labelId } },
    );
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateProjectLabel).toEqual({
      name: 'Infrastructure',
      description: 'Work on shared systems',
    });
    const removed = await gql(
      'mutation ($id: ID!) { deleteProjectLabel(id: $id) }',
      { ...scope, variables: { id: labelId } },
    );
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.deleteProjectLabel).toBe(labelId);
    const afterDelete = await gql(
      `query ($id: ID!) {
        project(id: $id) { labels(first: 10) { edges { node { id } } } }
        labels(first: 10) { edges { node { id } } }
      }`,
      { ...scope, variables: { id: platform.id } },
    );
    expectNoGraphQLErrors(afterDelete);
    expect(afterDelete.body.data.project.labels.edges).toEqual([]);
    expect(afterDelete.body.data.labels.edges).toEqual([
      { node: { id: issueLabel.id } },
    ]);
  });

  it('rejects cross-workspace assignments and changes to archived projects', async () => {
    const owner = await createAuthenticatedUser('Project label isolation');
    const workspace = await createWorkspace(owner, 'Project label home');
    const foreignWorkspace = await createWorkspace(
      owner,
      'Project label foreign',
    );
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const foreignScope = { ...scope, workspaceId: foreignWorkspace.id };
    const home = await gql(createLabel, {
      ...scope,
      variables: { name: 'Owned label' },
    });
    const foreign = await gql(createLabel, {
      ...foreignScope,
      variables: { name: 'Foreign label' },
    });
    expectNoGraphQLErrors(home);
    expectNoGraphQLErrors(foreign);
    const labelId = home.body.data.createProjectLabel.id;
    const foreignLabelId = foreign.body.data.createProjectLabel.id;
    const result = await gql(
      'mutation { createProject(input: { name: "Archived later" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(result);
    const projectId = result.body.data.createProject.id;
    const crossWorkspace = await gql(setLabels, {
      ...scope,
      variables: { projectId, labelIds: [foreignLabelId] },
    });
    expect(crossWorkspace.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const archive = await gql(
      'mutation ($id: ID!) { archiveProject(id: $id) { id } }',
      { ...scope, variables: { id: projectId } },
    );
    expectNoGraphQLErrors(archive);
    const archived = await gql(setLabels, {
      ...scope,
      variables: { projectId, labelIds: [labelId] },
    });
    expect(archived.body.errors[0].extensions.code).toBe('CONFLICT');
  });
});
