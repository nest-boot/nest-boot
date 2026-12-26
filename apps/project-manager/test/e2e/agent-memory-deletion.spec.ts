import { EntityManager } from '@mikro-orm/core';
import { User, Workspace } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { v7 as uuidv7 } from 'uuid';

import { MikroORMMemoryStorage } from '@/app/agent/storage/mikro-orm-memory-storage.js';

import { createPostgresE2eContext } from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Agent memory deletion (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace, addWorkspaceMember } =
    createWorkspaceAuthHelpers(ctx);

  it('deletes only the current owner’s messages and threads in a shared workspace', async () => {
    const owner = await createAuthenticatedUser('Memory owner');
    const other = await createAuthenticatedUser('Other memory owner');
    const workspace = Object.assign(
      new Workspace(),
      await createWorkspace(owner, 'Memory deletion'),
    );
    await addWorkspaceMember(owner, workspace.id, other.email);
    const app = await ctx.startWorker();
    const storage = app.get(MikroORMMemoryStorage);
    const em = app.get(EntityManager);
    const db = ctx.migrationOrm.em;
    const runAs = <T>(id: string, action: () => Promise<T>) =>
      RequestContext.run(
        async (request) => {
          request.set(EntityManager, em.fork());
          request.set(Workspace, workspace);
          request.set(User, Object.assign(new User(), { id }));
          return await action();
        },
        { type: 'test' },
      );
    const seed = async () => {
      const resourceId = await storage.ensureResourceId();
      const threadId = uuidv7();
      const messageId = uuidv7();
      await storage.saveThread({
        thread: {
          id: threadId,
          resourceId,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      await db.execute(
        "insert into agent_message (id, workspace_id, conversation_id, role, content) values (?, ?, ?, 'user', '{}')",
        [messageId, workspace.id, threadId],
      );
      return { threadId, messageId };
    };
    const own = await runAs(owner.user.id, seed);
    const foreign = await runAs(other.user.id, seed);
    await runAs(owner.user.id, async () => {
      await storage.deleteMessages([own.messageId, foreign.messageId]);
      expect(
        await db.execute(
          'select id from agent_message where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([{ id: foreign.messageId }]);
      await storage.deleteThread({ threadId: foreign.threadId });
      await storage.deleteThread({ threadId: own.threadId });
      expect(
        await db.execute(
          'select id from agent_conversation where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([{ id: foreign.threadId }]);
    });
  });
});
