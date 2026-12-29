import { v7 as uuidv7 } from 'uuid';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue editor (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

  /**
   * Seeds a workspace file without transferring bytes.
   * @param workspaceId - Workspace that owns the file.
   * @param status - Import state.
   * @returns The seeded file ID.
   */
  async function seedFile(workspaceId: string, status = 'READY') {
    const id = uuidv7();
    await ctx.migrationOrm.em.execute(
      "insert into file (kind, id, workspace_id, status, filename, mime_type, size, storage_key) values ('workspace', ?, ?, ?, 'note.txt', 'text/plain', 1, ?)",
      [
        id,
        workspaceId,
        status,
        status === 'READY' ? 'files/2026/12/21/' + id + '.txt' : null,
      ],
    );
    return { id };
  }

  it('saves draft files independently and rolls back invalid changes', async () => {
    const user = await createAuthenticatedUser('Draft files');
    const { id: workspaceId } = await createWorkspace(user, 'Draft files');
    const other = await createWorkspace(user, 'Other files');
    const a = await seedFile(workspaceId);
    const b = await seedFile(workspaceId);
    const foreign = await seedFile(other.id);
    const run = (query: string) =>
      gql(query, { workspaceId, cookies: user.cookies });
    const fields = 'id description attachments(first:5){edges{node{file{id}}}}';
    const made = await run(
      `mutation {issueCreate(input:{title:"Draft",attachmentFileIdsToAdd:["${a.id}"]}){${fields}}}`,
    );
    expectNoGraphQLErrors(made);
    const {
      id,
      description,
      attachments,
    }: {
      id: string;
      description: string | null;
      attachments: { edges: unknown[] };
    } = made.body.data.issueCreate;
    expect(description).toBeNull();
    expect(attachments.edges).toEqual([{ node: { file: { id: a.id } } }]);
    const edit = (file: string) =>
      run(
        `mutation {issueUpdate(id:"${id}",input:{description:"Next",attachmentFileIdsToRemove:["${a.id}"],attachmentFileIdsToAdd:["${file}"]}){${fields}}}`,
      );
    expect((await edit(foreign.id)).body.errors).toBeDefined();
    expect(
      (await edit((await seedFile(workspaceId, 'FAILED')).id)).body.errors,
    ).toBeDefined();
    expect(
      (await run(`{issue(id:"${id}"){${fields}}}`)).body.data.issue,
    ).toEqual(made.body.data.issueCreate);
    const saved = await edit(b.id);
    expectNoGraphQLErrors(saved);
    expect(saved.body.data.issueUpdate).toEqual({
      id,
      description: 'Next',
      attachments: { edges: [{ node: { file: { id: b.id } } }] },
    });
  });
});
