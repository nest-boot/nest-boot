import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const createProjectLabel = `mutation ($name: String!) {
  projectLabelCreate(input: { name: $name, color: "#5e6ad2" }) { id name }
}`;
const addLabels = `mutation ($projectId: ID!, $labelIdsToAdd: [ID!]!) {
  projectUpdate(id:$projectId,input: { labelIdsToAdd: $labelIdsToAdd }) { labels(first:10){edges {node {id}}} }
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
    const labelResult = await gql(createProjectLabel, {
      ...scope,
      variables: { name: 'Platform' },
    });
    expectNoGraphQLErrors(labelResult);
    const labelId = labelResult.body.data.projectLabelCreate.id;
    const seeded = await gql(
      `mutation {
        issueLabel: issueLabelCreate(input: { name: "Platform", color: "#eab308" }) { id }
        platform: projectCreate(input: { name: "Platform project" }) { id }
        other: projectCreate(input: { name: "Other project" }) { id }
      }`,
      scope,
    );
    expectNoGraphQLErrors(seeded);
    const { platform, other, issueLabel } = seeded.body.data;

    const assigned = await gql(addLabels, {
      ...scope,
      variables: { projectId: platform.id, labelIdsToAdd: [labelId, labelId] },
    });
    expectNoGraphQLErrors(assigned);
    expect(assigned.body.data.projectUpdate.labels.edges).toEqual([
      { node: { id: labelId } },
    ]);
    const invalid = await gql(addLabels, {
      ...scope,
      variables: { projectId: platform.id, labelIdsToAdd: [issueLabel.id] },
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

    const shared = await gql(addLabels, {
      ...scope,
      variables: { projectId: other.id, labelIdsToAdd: [labelId] },
    });
    expectNoGraphQLErrors(shared);
    const both = await gql(listProjects, scope);
    expectNoGraphQLErrors(both);
    expect(both.body.data.projects.edges).toEqual([
      {
        node: { id: other.id, labels: { edges: [{ node: { id: labelId } }] } },
      },
      {
        node: {
          id: platform.id,
          labels: { edges: [{ node: { id: labelId } }] },
        },
      },
    ]);

    const updated = await gql(
      `mutation ($id: ID!) {
        projectLabelUpdate(id: $id, input: { name: "Infrastructure", description: "Work on shared systems" }) { name description }
      }`,
      { ...scope, variables: { id: labelId } },
    );
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.projectLabelUpdate).toEqual({
      name: 'Infrastructure',
      description: 'Work on shared systems',
    });
    const removed = await gql(
      'mutation ($id: ID!) { projectLabelDelete(id: $id) }',
      { ...scope, variables: { id: labelId } },
    );
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.projectLabelDelete).toBe(labelId);
    const afterDelete = await gql(
      `query ($id: ID!) {
        project(id: $id) { labels(first: 10) { edges { node { id } } } }
        issueLabels(first: 1, filter: { name: "Platform" }) { edges { node { id } } }
      }`,
      { ...scope, variables: { id: platform.id } },
    );
    expectNoGraphQLErrors(afterDelete);
    expect(afterDelete.body.data.project.labels.edges).toEqual([]);
    expect(afterDelete.body.data.issueLabels.edges).toEqual([
      { node: { id: issueLabel.id } },
    ]);
  });

  it('can create with labels, add without replacing, and remove one label', async () => {
    const owner = await createAuthenticatedUser('Incremental labels');
    const workspace = await createWorkspace(owner, 'Incremental labels');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const ids: string[] = [];
    for (const name of ['First', 'Second']) {
      const result = await gql(createProjectLabel, {
        ...scope,
        variables: { name },
      });
      expectNoGraphQLErrors(result);
      ids.push(result.body.data.projectLabelCreate.id);
    }
    const result = await gql(
      'mutation ($id: ID!){projectCreate(input:{name:"Both",labelIdsToAdd:[$id]}){id}}',
      { ...scope, variables: { id: ids[0] } },
    );
    expectNoGraphQLErrors(result);
    const projectId = result.body.data.projectCreate.id;
    const added = await gql(addLabels, {
      ...scope,
      variables: { projectId, labelIdsToAdd: [ids[1]] },
    });
    expectNoGraphQLErrors(added);
    expect(added.body.data.projectUpdate.labels.edges).toHaveLength(2);
    const removed = await gql(
      'mutation ($id:ID!, $label:ID!){ projectUpdate(id:$id,input:{labelIdsToRemove:[$label]}){labels(first:10){edges{node{id}}}}}',
      { ...scope, variables: { id: projectId, label: ids[0] } },
    );
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.projectUpdate.labels.edges).toEqual([
      { node: { id: ids[1] } },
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
    const home = await gql(createProjectLabel, {
      ...scope,
      variables: { name: 'Owned label' },
    });
    const foreign = await gql(createProjectLabel, {
      ...foreignScope,
      variables: { name: 'Foreign label' },
    });
    expectNoGraphQLErrors(home);
    expectNoGraphQLErrors(foreign);
    const labelId = home.body.data.projectLabelCreate.id;
    const foreignLabelId = foreign.body.data.projectLabelCreate.id;
    const result = await gql(
      'mutation { projectCreate(input: { name: "Archived later" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(result);
    const projectId = result.body.data.projectCreate.id;
    const crossWorkspace = await gql(addLabels, {
      ...scope,
      variables: { projectId, labelIdsToAdd: [foreignLabelId] },
    });
    expect(crossWorkspace.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const archive = await gql(
      'mutation ($id: ID!) { projectArchive(id: $id) { id } }',
      { ...scope, variables: { id: projectId } },
    );
    expectNoGraphQLErrors(archive);
    const archived = await gql(addLabels, {
      ...scope,
      variables: { projectId, labelIdsToAdd: [labelId] },
    });
    expect(archived.body.errors[0].extensions.code).toBe('CONFLICT');
  });
});
