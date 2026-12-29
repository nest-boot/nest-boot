import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace attachments (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);

  /**
   * Inserts file metadata so attachment tests can exercise the real workspace policies.
   * @param workspaceId - The file's workspace.
   * @param options - File lifecycle and content settings.
   * @param options.status - The initial file status.
   * @param options.image - Use a PNG instead of a text file.
   * @returns The ID and unsigned download path.
   */
  async function seedFile(
    workspaceId: string,
    { status = 'READY', image = false } = {},
  ) {
    const id = uuidv7();
    const key = `files/2026/12/21/${id}.${image ? 'png' : 'txt'}`;
    await ctx.migrationOrm.em.execute(
      "insert into file (kind, id, workspace_id, status, filename, mime_type, size, storage_key) values ('workspace', ?, ?, ?, ?, ?, 1, ?)",
      [
        id,
        workspaceId,
        status,
        image ? 'photo.png' : 'note.txt',
        image ? 'image/png' : 'text/plain',
        status === 'READY' ? key : null,
      ],
    );
    return { id, url: '/files/' + key };
  }

  it.each([
    ['first', false],
    ['last', false],
    ['first', true],
    ['last', true],
  ] as const)(
    'restores a shared file when the first duplicate is undone %s (forwarded %s)',
    async (order, forwarded) => {
      const owner = await createAuthenticatedUser('Shared attachment');
      const { id: workspaceId } = await createWorkspace(
        owner,
        'Shared attachment',
      );
      const run = async (query: string) => {
        const res = await gql(query, { workspaceId, cookies: owner.cookies });
        expectNoGraphQLErrors(res);
        return res.body.data;
      };
      const { a, b, original, final }: Record<string, { id: string }> =
        await run(
          'mutation {a:issueCreate(input:{title:"A"}){id} b:issueCreate(input:{title:"B"}){id} original:issueCreate(input:{title:"Original"}){id} final:issueCreate(input:{title:"Final"}){id}}',
        );
      const file = await seedFile(workspaceId);
      const attach = async (id: string) => {
        const {
          issueAttachmentCreate,
        }: { issueAttachmentCreate: { id: string } } = await run(
          `mutation {issueAttachmentCreate(input:{issueId:"${id}",fileId:"${file.id}"}){id}}`,
        );
        return issueAttachmentCreate.id;
      };
      const mark = async (id: string, target: string) => {
        const { issueRelationCreate }: { issueRelationCreate: { id: string } } =
          await run(
            `mutation {issueRelationCreate(input:{issueId:"${id}",relatedIssueId:"${target}",type:DUPLICATE}){id}}`,
          );
        return issueRelationCreate.id;
      };
      const attachments = async (id: string) =>
        (
          await run(
            `{issue(id:"${id}"){attachments(first:5){edges{node{id file{id}}}}}}`,
          )
        ).issue.attachments.edges.map(
          ({ node }: { node: { id: string; file: { id: string } } }) => [
            node.id,
            node.file.id,
          ],
        );
      const left = await attach(a.id);
      const right = await attach(b.id);
      const first = await mark(a.id, original.id);
      const second = await mark(b.id, original.id);
      const next = forwarded ? await mark(original.id, final.id) : undefined;
      const target = forwarded ? final : original;
      expect(await attachments(target.id)).toEqual([[left, file.id]]);
      const remove = (id: string) =>
        run(`mutation {issueRelationDelete(id:"${id}")}`);
      const [one, two] = order === 'first' ? [first, second] : [second, first];
      await remove(one);
      expect(await attachments(target.id)).toEqual([
        [order === 'first' ? right : left, file.id],
      ]);
      await remove(two);
      if (next) {
        await remove(next);
      }
      expect(await attachments(a.id)).toEqual([[left, file.id]]);
      expect(await attachments(b.id)).toEqual([[right, file.id]]);
      expect(await attachments(original.id)).toEqual([]);
      expect(await attachments(final.id)).toEqual([]);
    },
  );

  it.each([
    'triage',
    'relation',
    'edit',
    'suggestion',
    'automatic suggestion',
    'chain-first',
    'chain-last',
  ])(
    'transfers and restores only the duplicate’s attachments via %s',
    async (path) => {
      const owner = await createAuthenticatedUser('Triage files');
      const { id: workspaceId } = await createWorkspace(owner, 'Triage files');
      const scope = { workspaceId, cookies: owner.cookies };
      const run = async (query: string) => {
        const res = await gql(query, scope);
        expectNoGraphQLErrors(res);
        return res.body.data;
      };
      let intake = '';
      if (path === 'triage') {
        await run(
          'mutation { workspaceSettingsUpdate(input: {triageEnabled: true}) { settings { triageEnabled } } }',
        );
        const [triage] = await workspaceIssueStatuses(scope);
        intake = `,statusId:"${triage.id}"`;
      }
      const {
        original,
        duplicate,
      }: { original: { id: string }; duplicate: { id: string } } = await run(
        `mutation {original:issueCreate(input:{title:"First"}){id} duplicate:issueCreate(input:{title:"Again"${intake}}){id}}`,
      );
      const file = await seedFile(workspaceId);
      const shared = await seedFile(workspaceId);
      for (const [issueId, fileId] of [
        [original.id, shared.id],
        [duplicate.id, shared.id],
        [duplicate.id, file.id],
      ]) {
        await run(
          `mutation {issueAttachmentCreate(input:{issueId:"${issueId}",fileId:"${fileId}"}){id}}`,
        );
      }
      const pair = `issueId:"${duplicate.id}",relatedIssueId:"${original.id}"`;
      if (path === 'triage') {
        await run(
          `mutation {issueTriage(id:"${duplicate.id}",input:{action:DUPLICATE,relatedIssueId:"${original.id}"}){id}}`,
        );
      } else if (path === 'suggestion' || path === 'automatic suggestion') {
        if (path === 'automatic suggestion') {
          await run(
            'mutation {workspaceSettingsUpdate(input:{triageIntelligenceSimilarIssueMode:AUTO_APPLY}){settings{triageIntelligenceSimilarIssueMode}}}',
          );
        }
        ctx.agentModel.reviews.set(duplicate.id, () =>
          Promise.resolve(
            JSON.stringify({
              suggestions: [
                {
                  type: 'SIMILAR_ISSUE',
                  score: 92,
                  suggestedIssueId: original.id,
                  reasons: [{ text: 'Same report', references: [] }],
                },
              ],
            }),
          ),
        );
        const generated = await run(
          `mutation{issueSuggestionsGenerate(issueId:"${duplicate.id}"){issue{suggestions(first:1){edges{node{id}}}}}}`,
        );
        if (path === 'suggestion') {
          const suggestionId = generated.issueSuggestionsGenerate.issue
            .suggestions.edges[0].node.id as string;
          await run(
            `mutation{issueSuggestionAccept(id:"${suggestionId}"){id}}`,
          );
        }
      } else {
        const {
          issueRelationCreate: related,
        }: { issueRelationCreate: { id: string } } = await run(
          `mutation {issueRelationCreate(input:{${pair},type:RELATED}){id}}`,
        );
        if (path === 'edit') {
          await run(
            `mutation {issueRelationUpdate(id:"${related.id}",input:{${pair},type:DUPLICATE}){id}}`,
          );
        } else {
          await run(
            `mutation {issueRelationCreate(input:{${pair},type:DUPLICATE}){id}}`,
          );
        }
      }
      const files = async (id: string) =>
        (
          await run(
            `{issue(id:"${id}"){attachments(first:5){edges{node{file{id}}}}}}`,
          )
        ).issue.attachments.edges.map(
          ({ node }: { node: { file: { id: string } } }) => node.file.id,
        );
      expect(await files(duplicate.id)).toEqual([]);
      expect((await files(original.id)).sort()).toEqual(
        [file.id, shared.id].sort(),
      );
      const { issue } = await run(
        `{issue(id:"${duplicate.id}"){relations(first:5){edges{node{id type}}} inverseRelations(first:5){edges{node{id}}}}}`,
      );
      expect(issue.inverseRelations.edges).toEqual([]);
      expect(issue.relations.edges).toMatchObject([
        { node: { type: 'DUPLICATE' } },
      ]);
      const relationId = issue.relations.edges[0].node.id as string;
      if (path.startsWith('chain')) {
        const { issueCreate: final }: { issueCreate: { id: string } } =
          await run('mutation {issueCreate(input:{title:"Third"}){id}}');
        await run(
          `mutation {issueAttachmentCreate(input:{issueId:"${final.id}",fileId:"${file.id}"}){id}}`,
        );
        const {
          issueRelationCreate: next,
        }: { issueRelationCreate: { id: string } } = await run(
          `mutation{issueRelationCreate(input:{issueId:"${original.id}",relatedIssueId:"${final.id}",type:DUPLICATE}){id}}`,
        );
        const order =
          path === 'chain-first'
            ? [relationId, next.id]
            : [next.id, relationId];
        for (const id of order) {
          await run(`mutation {issueRelationDelete(id:"${id}")}`);
          if (id === relationId) {
            expect((await files(duplicate.id)).sort()).toEqual(
              [file.id, shared.id].sort(),
            );
          }
        }
        expect(await files(final.id)).toEqual([file.id]);
      } else if (path === 'edit') {
        const [status] = await workspaceIssueStatuses(scope);
        await run(
          `mutation { issueUpdate(id:"${duplicate.id}",input:{statusId:"${status.id}"}){id} }`,
        );
      } else {
        await run(`mutation {issueRelationDelete(id:"${relationId}")}`);
      }
      expect((await files(duplicate.id)).sort()).toEqual(
        [file.id, shared.id].sort(),
      );
      expect(await files(original.id)).toEqual([shared.id]);
    },
  );

  it('charges one point per selected used field and settles against the returned files', async () => {
    const owner = await createAuthenticatedUser('Usage cost');
    const { id: workspaceId } = await createWorkspace(owner, 'Usage cost');
    await seedFile(workspaceId);
    await seedFile(workspaceId);
    const read = (includeUsage: boolean) =>
      gql(
        `query ($includeUsage: Boolean!) {
          currentWorkspace {
            files(first: 5) { edges { node { id used @include(if: $includeUsage) } } }
          }
        }`,
        { workspaceId, cookies: owner.cookies, variables: { includeUsage } },
      );
    const plain = await read(false);
    const selected = await read(true);
    expectNoGraphQLErrors(plain);
    expectNoGraphQLErrors(selected);
    const baseline: { requestedQueryCost: number; actualQueryCost: number } =
      plain.body.extensions.cost;
    expect(selected.body.extensions.cost).toMatchObject({
      requestedQueryCost: baseline.requestedQueryCost + 5,
      actualQueryCost: baseline.actualQueryCost + 2,
    });
    expect(selected.body.data.currentWorkspace.files.edges).toMatchObject([
      { node: { used: false } },
      { node: { used: false } },
    ]);
  });

  it('keeps project Markdown references and independent attachments separate', async () => {
    const owner = await createAuthenticatedUser('Project images');
    const { id: workspaceId } = await createWorkspace(owner, 'Project images');
    const scope = { cookies: owner.cookies, workspaceId };
    const image = await seedFile(workspaceId, { image: true });
    const description = `![Plan](${image.url}?token=expired#file=${image.id})`;
    const fields =
      'description descriptionFiles(first: 5) { edges { node { id used } } } attachments(first: 5) { edges { node { id file { id } } } }';
    const created = await gql(
      `mutation ($description: String!) { projectCreate(input: {name: "Plan", description: $description}) { id ${fields} } }`,
      { ...scope, variables: { description } },
    );
    expectNoGraphQLErrors(created);
    const project = created.body.data.projectCreate;
    const projectId = project.id as string;
    expect(project.description).toContain(image.url + '?token=');
    expect(project.description).not.toContain('expired');
    expect(project.descriptionFiles.edges).toEqual([
      { node: { id: image.id, used: true } },
    ]);
    expect(project.attachments.edges).toEqual([]);
    expect(
      await ctx.migrationOrm.em.execute(
        'select description from project where id = ?',
        [projectId],
      ),
    ).toEqual([{ description: `![Plan](${image.url})\n` }]);

    const attach = () =>
      gql(
        'mutation ($projectId: ID!, $fileId: ID!) { projectAttachmentCreate(input: {projectId: $projectId, fileId: $fileId}) { id file { id url } } }',
        { ...scope, variables: { projectId, fileId: image.id } },
      );
    const added = await attach();
    expectNoGraphQLErrors(added);
    const attachment = added.body.data.projectAttachmentCreate;
    expect(attachment.file.url).toContain(image.url + '?token=');
    const repeated = await attach();
    expectNoGraphQLErrors(repeated);
    expect(repeated.body.data.projectAttachmentCreate.id).toBe(attachment.id);
    const update = async (input: Record<string, unknown>) => {
      const result = await gql(
        `mutation ($id: ID!, $input: ProjectUpdateInput!) { projectUpdate(id: $id, input: $input) { ${fields} } }`,
        { ...scope, variables: { id: projectId, input } },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.projectUpdate;
    };
    expect((await update({ name: 'Renamed' })).descriptionFiles).toEqual(
      project.descriptionFiles,
    );
    const cleared = await update({ description: null });
    expect(cleared.description).toBeNull();
    expect(cleared.descriptionFiles.edges).toEqual([]);
    expect(cleared.attachments.edges).toEqual([
      { node: { id: attachment.id, file: { id: image.id } } },
    ]);
    const usage = async () => {
      const response = await gql(
        'query ($id: ID!) { currentWorkspace { file(id: $id) { used } } }',
        { ...scope, variables: { id: image.id } },
      );
      expectNoGraphQLErrors(response);
      return response.body.data.currentWorkspace.file.used;
    };
    expect(await usage()).toBe(true);
    const removed = await gql(
      'mutation ($id: ID!) { projectAttachmentDelete(id: $id) }',
      { ...scope, variables: { id: attachment.id } },
    );
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.projectAttachmentDelete).toBe(attachment.id);
    expect(await usage()).toBe(false);
    const restored = await update({ description: project.description });
    expect(restored.descriptionFiles).toEqual(project.descriptionFiles);
    expect(restored.attachments.edges).toEqual([]);
  });

  it('only attaches ready files in the active workspace to writable owners', async () => {
    const owner = await createAuthenticatedUser('File access');
    const { id: workspaceId } = await createWorkspace(owner, 'File access');
    const other = await createWorkspace(owner, 'Other files');
    const scope = { cookies: owner.cookies, workspaceId };
    const [status] = await workspaceIssueStatuses(scope);
    const created = await gql(
      'mutation ($status: ID!) { issueCreate(input: {title: "Notes", statusId: $status, priority: 1}) { id } projectCreate(input: {name: "Notes"}) { id } }',
      { ...scope, variables: { status: status.id } },
    );
    expectNoGraphQLErrors(created);
    const issueId = created.body.data.issueCreate.id as string;
    const projectId = created.body.data.projectCreate.id as string;
    const file = await seedFile(workspaceId);
    const foreign = await seedFile(other.id);
    const pending = await seedFile(workspaceId, { status: 'PENDING' });
    const attach =
      'mutation ($issueId: ID!, $fileId: ID!) { issueAttachmentCreate(input: {issueId: $issueId, fileId: $fileId}) { id createdAt file { id filename used } } }';
    for (const fileId of [foreign.id, pending.id]) {
      const result = await gql(attach, {
        ...scope,
        variables: { issueId, fileId },
      });
      expect(result.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }
    const reader = await createWorkspaceApiKey(owner, workspaceId, {
      name: 'Reader',
      permissions: ['ISSUE__READ', 'PROJECT__READ', 'WORKSPACE_FILE__READ'],
    });
    const variables = { issueId, fileId: file.id };
    const denied = await gql(attach, {
      workspaceId,
      bearerToken: reader.apiKey,
      variables,
    });
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');

    const added = await gql(attach, { ...scope, variables });
    expectNoGraphQLErrors(added);
    const attachment = added.body.data.issueAttachmentCreate;
    expect(attachment.file).toEqual({
      id: file.id,
      filename: 'note.txt',
      used: true,
    });
    const secondFile = await seedFile(workspaceId);
    const secondLink = await gql(attach, {
      ...scope,
      variables: { issueId, fileId: secondFile.id },
    });
    expectNoGraphQLErrors(secondLink);
    const page = async (after?: string) => {
      const result = await gql(
        `query ($issueId: ID!, $after: String) {
          issue(id: $issueId) {
            attachments(first: 1, after: $after) {
              edges { node { file { id } } }
              pageInfo { hasNextPage endCursor }
            }
          }
        }`,
        { ...scope, variables: { issueId, after } },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.issue.attachments;
    };
    const firstPage = await page();
    expect(firstPage.edges).toEqual([
      { node: { file: { id: secondFile.id } } },
    ]);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);
    const lastPage = await page(firstPage.pageInfo.endCursor);
    expect(lastPage.edges).toEqual([{ node: { file: { id: file.id } } }]);
    expect(lastPage.pageInfo.hasNextPage).toBe(false);
    const remove = 'mutation ($id: ID!) { issueAttachmentDelete(id: $id) }';
    expectNoGraphQLErrors(
      await gql(remove, {
        ...scope,
        variables: { id: secondLink.body.data.issueAttachmentCreate.id },
      }),
    );

    const projectLink = await gql(
      'mutation ($projectId: ID!, $fileId: ID!) { projectAttachmentCreate(input: {projectId: $projectId, fileId: $fileId}) { id } }',
      { ...scope, variables: { projectId, fileId: file.id } },
    );
    expectNoGraphQLErrors(projectLink);
    const read = async () => {
      const result = await gql(
        `query ($issueId: ID!, $projectId: ID!) {
        issue(id: $issueId) { descriptionFiles(first: 1) { edges { node { id } } } attachments(first: 1) { edges { node { id file { id } } } } }
        project(id: $projectId) { attachments(first: 1) { edges { node { id file { id } } } } }
      }`,
        {
          workspaceId,
          bearerToken: reader.apiKey,
          variables: { issueId, projectId },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const data = await read();
    expect(data.issue.descriptionFiles.edges).toEqual([]);
    expect(data.issue.attachments.edges).toEqual([
      { node: { id: attachment.id, file: { id: file.id } } },
    ]);
    expect(data.project.attachments.edges).toHaveLength(1);
    const crossWorkspace = await gql(remove, {
      ...scope,
      workspaceId: other.id,
      variables: { id: attachment.id },
    });
    expect(crossWorkspace.body.errors?.[0].extensions.code).toBe('NOT_FOUND');
    const removed = await gql(remove, {
      ...scope,
      variables: { id: attachment.id },
    });
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.issueAttachmentDelete).toBe(attachment.id);
    expect((await read()).project.attachments.edges).toHaveLength(1);
    expectNoGraphQLErrors(await gql(attach, { ...scope, variables }));
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { issueArchive(id: $id) { id } }', {
        ...scope,
        variables: { id: issueId },
      }),
    );
    const archived = await gql(attach, { ...scope, variables });
    expect(archived.body.errors?.[0].extensions.code).toBe('CONFLICT');
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { workspaceFileDelete(id: $id) }', {
        ...scope,
        variables: { id: file.id },
      }),
    );
    const hidden = await read();
    expect(hidden.project.attachments.edges).toEqual([]);
    expect(hidden.issue.attachments.edges).toEqual([]);
  });
});
