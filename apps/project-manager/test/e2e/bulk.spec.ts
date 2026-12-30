import { JobAuthService } from '@nest-boot/auth/queue';
import { BaseJob } from '@nest-boot/queue';
import { DiscoveryService } from '@nestjs/core';
import { z } from 'zod';

import { AgentSkillBulkDeleteJob } from '@/app/agent-skill/jobs/agent-skill-bulk-delete.job.js';
import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { IssueBulkArchiveJob } from '@/app/issue/jobs/issue-bulk-archive.job.js';
import { ProjectBulkArchiveJob } from '@/app/project/jobs/project-bulk-archive.job.js';
import { WorkspaceFileBulkDeleteJob } from '@/app/workspace-file/jobs/workspace-file-bulk-delete.job.js';

import {
  collectSetCookies,
  createPostgresE2eContext,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace bulk operations (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createWorkspace, createAuthenticatedUser, addWorkspaceMember } =
    createWorkspaceAuthHelpers(ctx);

  it('runs every bulk job as the submitter on one worker without stalled-job redelivery', async () => {
    const app = await ctx.startWorker(['bulk']);
    const queue = app.get(BulkQueue);
    expect(app.get(IssueBulkArchiveJob).queue).toBe(queue);
    expect(app.get(ProjectBulkArchiveJob).queue).toBe(queue);
    expect(app.get(WorkspaceFileBulkDeleteJob).queue).toBe(queue);
    expect(app.get(AgentSkillBulkDeleteJob).queue).toBe(queue);
    const bulkJobs = app
      .get(DiscoveryService)
      .getProviders()
      .map(({ instance }) => instance)
      .filter(
        (job): job is BaseJob => job instanceof BaseJob && job.queue === queue,
      );
    expect(bulkJobs.length).toBeGreaterThan(0);
    for (const job of bulkJobs) {
      expect(job.authorization, job.name).toBe(app.get(JobAuthService));
    }
    // BullMQ handles lock loss separately from ordinary job attempts.
    expect(queue.worker.opts.maxStalledCount).toBe(0);
  });

  it('rejects direct submissions without an authorized request', async () => {
    const app = await ctx.startWorker(['bulk']);
    await expect(
      app.get(IssueBulkArchiveJob).add({ query: 'priority:1' }),
    ).rejects.toThrow();
  });

  it('restores a fixed HTTP timezone when evaluating a queued date filter', async () => {
    const owner = await createAuthenticatedUser('Bulk timezone');
    const workspace = await createWorkspace(owner, 'Bulk timezone');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation { issueCreate(input:{title:"Near midnight",priority:1}){id} }',
      scope,
    );
    const id = created.body.data.issueCreate.id;
    // In -03:30 this instant is still March 7, unlike UTC or UTC+8.
    await ctx.migrationOrm.em.execute(
      "update issue set created_at = '2026-03-08T03:29:59Z' where id = ?",
      [id],
    );
    const queued = await ctx
      .gql(
        'mutation($filter:IssueFilter){issueBulkUpdate(filter:$filter,input:{priority:2}){job{id}}}',
        { ...scope, variables: { filter: { created_at: '2026-03-07' } } },
      )
      .set('x-timezone', '-03:30');
    expect(queued.body.errors, queued.text).toBeUndefined();
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () => {
          const result = await ctx.gql(
            'query($id:ID!){issue(id:$id){priority}}',
            {
              ...scope,
              variables: { id },
            },
          );
          return result.body.data?.issue.priority;
        },
        { timeout: 10000 },
      )
      .toBe(2);
  }, 30000);

  it('records failed jobs and isolates history by workspace', async () => {
    const owner = await createAuthenticatedUser('Bulk owner');
    const workspace = await createWorkspace(owner, 'Bulk operations');
    const other = await createWorkspace(owner, 'Other operations');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    /**
     * Runs a GraphQL request in the selected workspace.
     * @param query - Operation document.
     * @param variables - Input values.
     * @returns The successful response data.
     */
    async function execute(
      query: string,
      variables: Record<string, unknown> = {},
    ) {
      const response = await ctx.gql(query, { ...scope, variables });
      expect(response.body.errors, response.text).toBeUndefined();
      return response.body.data;
    }
    const { issueCreate: issue } = await execute(
      'mutation { issueCreate(input:{title:"Release"}){id} }',
    );
    const variables = { filter: { id: { $in: [issue.id] } } };
    const statusId = crypto.randomUUID();
    const {
      issueBulkUpdate: { job },
    } = await execute(
      'mutation($filter:IssueFilter,$status:ID!){issueBulkUpdate(filter:$filter,input:{statusId:$status}){job{id name queue status progress}}}',
      { ...variables, status: statusId },
    );
    expect(job).toMatchObject({
      name: 'issue-bulk-update',
      queue: 'bulk',
      status: 'WAITING',
      progress: 0,
    });
    const worker = await ctx.startWorker(['bulk', 'job']);
    const status = 'query($id:ID!){job(id:$id){id name queue status progress}}';
    await expect
      .poll(async () => (await execute(status, { id: job.id })).job, {
        timeout: 10000,
      })
      .toMatchObject({
        status: 'FAILED',
        progress: 100,
      });
    const snapshot = await ctx.migrationOrm.em.execute<{
      job_id: string;
      payload: Record<string, unknown>;
      headers: Record<string, unknown>;
      progress: number;
      return_value: unknown;
      failed_reason: string | null;
    }>(
      'select job_id, payload, headers, progress, return_value, failed_reason from job where id = ?',
      [job.id],
      'get',
    );
    expect(z.uuidv7().safeParse(snapshot.job_id).success).toBe(true);
    const queued = await worker.get(BulkQueue).getJob(snapshot.job_id);
    expect(queued?.name).toBe('issue-bulk-update');
    expect(queued?.data.payload).toMatchObject({ input: { statusId } });
    for (const key of [
      'action',
      'userId',
      'workspaceId',
      'memberId',
      'grants',
      'timezone',
      'headers',
    ]) {
      expect(queued?.data.payload).not.toHaveProperty(key);
    }
    expect(snapshot.payload).toEqual(queued?.data.payload);
    expect(snapshot.headers).toEqual(queued?.data.headers);
    expect(snapshot).toMatchObject({
      headers: {
        language: expect.any(String),
        timezone: expect.any(String),
        'auth-user-id': expect.any(String),
        'auth-workspace-id': workspace.id,
        'auth-workspace-member-id': expect.any(String),
      },
    });
    await expect(queued?.updateData(queued.data)).rejects.toThrow(
      'Cannot modify an authorized job',
    );
    expect(snapshot).toMatchObject({
      progress: 100,
      return_value: null,
      failed_reason: 'Some resources could not be processed',
    });
    const history =
      'query($filter:JobFilter){currentWorkspace{jobs(first:10,filter:$filter){edges{node{id name queue status progress}}}}}';
    const failed = { filter: { status: { $eq: 'failed' } } };
    await expect
      .poll(
        async () =>
          (await execute(history, failed)).currentWorkspace.jobs.edges,
        {
          timeout: 10000,
        },
      )
      .toMatchObject([
        {
          node: {
            name: 'issue-bulk-update',
            queue: 'bulk',
            status: 'FAILED',
            id: job.id,
          },
        },
      ]);
    const { issueBulkArchive } = await execute(
      'mutation($filter:IssueFilter){issueBulkArchive(filter:$filter){job{id}}}',
      variables,
    );
    await expect
      .poll(
        async () =>
          (await execute(status, { id: issueBulkArchive.job.id })).job,
        { timeout: 10000 },
      )
      .toMatchObject({
        name: 'issue-bulk-archive',
        queue: 'bulk',
        status: 'COMPLETED',
        progress: 100,
      });
    const colleague = await createAuthenticatedUser('Bulk colleague');
    await addWorkspaceMember(owner, workspace.id, colleague.email);
    const visible = await ctx.gql(history, {
      workspaceId: workspace.id,
      cookies: colleague.cookies,
      variables: failed,
    });
    expect(
      visible.body.data?.currentWorkspace.jobs.edges,
      visible.text,
    ).toMatchObject([
      { node: { status: 'FAILED', id: job.id, progress: 100 } },
    ]);
    scope.workspaceId = other.id;
    expect(
      (await execute(history, failed)).currentWorkspace.jobs.edges,
    ).toEqual([]);
    // Personal visibility is independent of the currently selected workspace.
    expect((await execute(status, { id: job.id })).job).toMatchObject({
      id: job.id,
    });
    const personal = await ctx.gql(status, {
      cookies: colleague.cookies,
      variables: { id: job.id },
    });
    expect(personal.body.errors, personal.text).toBeUndefined();
    expect(personal.body.data?.job).toBeNull();
  }, 40000);

  it('intersects the saved view, query and filter at execution and records partial failures', async () => {
    const owner = await createAuthenticatedUser('Project bulk owner');
    const workspace = await createWorkspace(owner, 'Bulk projects');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation { a:projectCreate(input:{name:"Atlas", startDate:"2027-03-01", priority:1}){id} b:projectCreate(input:{name:"Borealis",priority:1}){id} c:projectCreate(input:{name:"Curie",priority:2}){id} view:workspaceCustomViewCreate(input:{resourceType:PROJECT,name:"High",definition:{query:"priority:1"}}){id}}',
      scope,
    );
    expect(created.body.errors, created.text).toBeUndefined();
    const { a, b, c, view } = created.body.data;
    const result = await ctx.gql(
      'mutation($view:ID!,$filter:ProjectFilter){projectBulkUpdate(customViewId:$view,query:"priority:1 OR priority:2",filter:$filter,input:{priority:0,targetDate:"2027-02-01"}){job{id name status progress}}}',
      {
        ...scope,
        variables: {
          view: view.id,
          filter: { id: { $in: [a.id, b.id, c.id] } },
        },
      },
    );
    expect(result.body.data?.projectBulkUpdate.job, result.text).toMatchObject({
      name: 'project-bulk-update',
      status: 'WAITING',
    });
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () =>
          (
            await ctx.gql('query($id:ID!){job(id:$id){status progress}}', {
              ...scope,
              variables: { id: result.body.data.projectBulkUpdate.job.id },
            })
          ).body.data?.job,
        { timeout: 10000 },
      )
      .toMatchObject({
        status: 'FAILED',
        progress: 100,
      });
    const projects = await ctx.gql(
      'query { projects(first:10){edges{node{name priority}}}}',
      scope,
    );
    expect(projects.body.data.projects.edges).toEqual([
      { node: { name: 'Atlas', priority: 1 } },
      { node: { name: 'Borealis', priority: 0 } },
      { node: { name: 'Curie', priority: 2 } },
    ]);
  }, 40000);

  it('runs file and skill deletion through their own services', async () => {
    const owner = await createAuthenticatedUser('Asset bulk owner');
    const workspace = await createWorkspace(owner, 'Bulk assets');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const fileId = crypto.randomUUID();
    await ctx.migrationOrm.em.execute(
      "insert into file (kind, id, workspace_id, status, filename, mime_type, size, storage_key) values ('workspace', ?, ?, 'READY', 'note.txt', 'text/plain', 1, ?)",
      [fileId, workspace.id, fileId],
    );
    const skill = await ctx.gql(
      'mutation{agentSkillCreate(input:{name:"sample",title:"Sample",description:"Test skill",instructions:"Do something"}){id}}',
      scope,
    );
    expect(skill.body.errors, skill.text).toBeUndefined();
    const batch = await ctx.gql(
      'mutation($files:WorkspaceFileFilter,$skills:AgentSkillFilter){ files:workspaceFileBulkDelete(filter:$files){job{id name status progress}} skills:agentSkillBulkDelete(filter:$skills){job{id name status progress}}}',
      {
        ...scope,
        variables: {
          files: { id: { $in: [fileId] } },
          skills: { id: { $in: [skill.body.data.agentSkillCreate.id] } },
        },
      },
    );
    expect(batch.body.errors, batch.text).toBeUndefined();
    expect(batch.body.data.files.job.name).toBe('workspace-file-bulk-delete');
    expect(batch.body.data.skills.job.name).toBe('agent-skill-bulk-delete');
    await ctx.startWorker(['bulk', 'job']);
    for (const { job } of [batch.body.data.files, batch.body.data.skills]) {
      expect(job).toMatchObject({ status: 'WAITING', progress: 0 });
      await expect
        .poll(
          async () =>
            (
              await ctx.gql('query($id:ID!){job(id:$id){status progress}}', {
                ...scope,
                variables: { id: job.id },
              })
            ).body.data?.job,
          { timeout: 10000 },
        )
        .toEqual({ status: 'COMPLETED', progress: 100 });
    }
    const data = await ctx.gql(
      'query{agentSkills(first:10){edges{node{id}}}currentWorkspace{files(first:10){edges{node{id}}}}}',
      scope,
    );
    expect(data.body.data, data.text).toMatchObject({
      agentSkills: { edges: [] },
      currentWorkspace: { files: { edges: [] } },
    });
  }, 40000);

  it('finishes an accepted operation after sign-out and exposes history after signing back in', async () => {
    const owner = await createAuthenticatedUser('Bulk sign out');
    const workspace = await createWorkspace(owner, 'Bulk sign out');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation { issueCreate(input:{title:"Approved before sign-out"}){id} }',
      scope,
    );
    expect(created.body.errors, created.text).toBeUndefined();
    const queued = await ctx.gql(
      'mutation($filter:IssueFilter){issueBulkArchive(filter:$filter){job{id status progress}}}',
      {
        ...scope,
        variables: {
          filter: { id: { $in: [created.body.data.issueCreate.id] } },
        },
      },
    );
    expect(queued.body.data?.issueBulkArchive.job.status, queued.text).toBe(
      'WAITING',
    );
    const revoked = await ctx.gql('mutation{currentUserSessionsRevoke}', scope);
    expect(revoked.body.data?.currentUserSessionsRevoke, revoked.text).toBe(
      true,
    );
    await ctx.startWorker(['bulk', 'job']);
    const { signInWithEmail } = createWorkspaceAuthHelpers(ctx);
    const login = await signInWithEmail({
      email: owner.email,
      password: owner.password,
    });
    const fresh = { ...scope, cookies: collectSetCookies(login) };
    await expect
      .poll(
        async () =>
          (
            await ctx.gql(
              'query{currentWorkspace{jobs(first:5){edges{node{id status progress}}}}}',
              fresh,
            )
          ).body.data?.currentWorkspace.jobs.edges,
        { timeout: 10000 },
      )
      .toMatchObject([
        {
          node: {
            status: 'COMPLETED',
            id: queued.body.data.issueBulkArchive.job.id,
            progress: 100,
          },
        },
      ]);
    const issues = await ctx.gql(
      'query{issues(first:5){edges{node{id}}}}',
      fresh,
    );
    expect(issues.body.data?.issues.edges).toEqual([]);
  }, 40000);

  it('rejects unauthorized submissions and fails a pending job when its API key is revoked', async () => {
    const { createWorkspaceApiKey } = createWorkspaceAuthHelpers(ctx);
    const owner = await createAuthenticatedUser('Bulk key owner');
    const workspace = await createWorkspace(owner, 'Bulk API');
    const workspaceId = workspace.id;
    const scope = { workspaceId, cookies: owner.cookies };
    const reader = await createWorkspaceApiKey(owner, workspaceId, {
      name: 'Read only',
      permissions: ['ISSUE__READ'],
    });
    const writer = await createWorkspaceApiKey(owner, workspaceId, {
      name: 'Bulk archive',
      permissions: ['ISSUE__WRITE'],
    });
    const archive =
      'mutation {issueBulkArchive(query:"priority:1"){job{id status progress}}}';
    const denied = await ctx.gql(archive, {
      workspaceId,
      bearerToken: reader.apiKey,
    });
    expect(denied.body.errors?.[0].extensions.code, denied.text).toBe(
      'FORBIDDEN',
    );
    const keyScope = { workspaceId, bearerToken: writer.apiKey };
    const restricted = await ctx.gql(
      'mutation($id:ID!){issueBulkUpdate(query:"priority:1",input:{cycleId:$id}){job{id}}}',
      { ...keyScope, variables: { id: crypto.randomUUID() } },
    );
    expect(restricted.body.errors?.[0].extensions.code, restricted.text).toBe(
      'FORBIDDEN',
    );
    const result = await ctx.gql(archive, keyScope);
    expect(result.body.errors, result.text).toBeUndefined();
    const job = result.body.data.issueBulkArchive.job;
    expect(job).toMatchObject({ status: 'WAITING', progress: 0 });
    const status = 'query($id:ID!){job(id:$id){id status progress}}';
    const variables = { id: job.id };
    const pending = await ctx.gql(status, { ...keyScope, variables });
    expect(pending.body.errors?.[0].extensions.code, pending.text).toBe(
      'FORBIDDEN',
    );
    const visible = await ctx.gql(status, { ...scope, variables });
    expect(visible.body.data?.job, visible.text).toMatchObject({
      id: job.id,
      status: 'WAITING',
      progress: 0,
    });
    const revoked = await ctx.gql(
      'mutation($id:ID!){workspaceApiKeyRevoke(id:$id){revokedAt}}',
      { ...scope, variables: { id: writer.entity.id } },
    );
    expect(revoked.body.errors, revoked.text).toBeUndefined();
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () =>
          (await ctx.gql(status, { ...scope, variables })).body.data?.job,
        { timeout: 20000 },
      )
      .toMatchObject({ status: 'FAILED', progress: 0 });
    const [history] = await ctx.migrationOrm.em.execute(
      'select headers from job where id=?',
      [job.id],
    );
    expect(history.headers).toMatchObject({
      'auth-api-key-id': writer.entity.id,
      'auth-user-id': owner.user.id,
      'auth-workspace-id': workspaceId,
      'auth-workspace-member-id': expect.any(String),
    });
  }, 40000);

  it('uses a stable cursor when archived rows disappear from later pages', async () => {
    const owner = await createAuthenticatedUser('Bulk pages');
    const { id: workspaceId } = await createWorkspace(owner, 'Bulk pages');
    const scope = { workspaceId, cookies: owner.cookies };
    const next = await ctx.gql(
      'mutation {issueBulkArchive(query:"priority:1"){job{id}}}',
      scope,
    );
    expect(next.body.errors, next.text).toBeUndefined();
    const id = next.body.data.issueBulkArchive.job.id;
    const status = 'query($id:ID!){job(id:$id){id status progress}}';
    // All matches arrive after submission. Archiving the first 100 removes
    // them from the connection before the second page is requested.
    const created = await ctx.gql(
      'mutation{issueCreate(input:{title:"Other",priority:2}){id}}',
      scope,
    );
    expect(created.body.errors, created.text).toBeUndefined();
    await ctx.migrationOrm.em.execute(
      `insert into issue (id, workspace_id, number, position, title, priority, status_id)
      select gen_random_uuid(), workspace_id, n, 'bulk'||n, 'Item '||n, 1, status_id
      from issue cross join generate_series(2, 104) n where id = ?`,
      [created.body.data.issueCreate.id],
    );
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () =>
          (
            await ctx.gql(status, {
              ...scope,
              variables: { id },
            })
          ).body.data?.job,
        { timeout: 20000 },
      )
      .toMatchObject({ status: 'COMPLETED', progress: 100 });
    const active = await ctx.gql(
      'query{issues(first:5){edges{node{title}}}}',
      scope,
    );
    expect(active.body.data.issues.edges).toEqual([
      { node: { title: 'Other' } },
    ]);
  }, 40000);

  it('rechecks the submitter’s role when an accepted job starts', async () => {
    const owner = await createAuthenticatedUser('Bulk role owner');
    const actor = await createAuthenticatedUser('Bulk role member');
    const { id: workspaceId } = await createWorkspace(owner, 'Bulk role');
    const member = await addWorkspaceMember(owner, workspaceId, actor.email);
    const scope = { workspaceId, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation{issueCreate(input:{title:"Keep active",priority:1}){id}}',
      scope,
    );
    expect(created.body.errors, created.text).toBeUndefined();
    const accepted = await ctx.gql(
      'mutation{issueBulkArchive(query:"priority:1"){job{id}}}',
      { workspaceId, cookies: actor.cookies },
    );
    expect(accepted.body.errors, accepted.text).toBeUndefined();
    const id = accepted.body.data.issueBulkArchive.job.id;
    // Keep membership and read access while removing the role granting write.
    await ctx.migrationOrm.em.execute(
      "update workspace_member set roles='{}', permissions='{issue:read}' where id=?",
      [member.id],
    );
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () => {
          const result = await ctx.gql('query($id:ID!){job(id:$id){status}}', {
            ...scope,
            variables: { id },
          });
          return result.body.data?.job?.status;
        },
        { timeout: 10000 },
      )
      .toBe('FAILED');
    const [row] = await ctx.migrationOrm.em.execute(
      'select archived_at from issue where id=?',
      [created.body.data.issueCreate.id],
    );
    expect(row.archived_at).toBeNull();
  }, 40000);

  it('distinguishes user members from service accounts for project changes', async () => {
    const { createWorkspaceApiKey } = createWorkspaceAuthHelpers(ctx);
    const owner = await createAuthenticatedUser('Bulk membership');
    const { id: workspaceId } = await createWorkspace(owner, 'Project members');
    const update =
      'mutation{projectBulkUpdate(query:"priority:1",input:{leaderId:null}){job{id}}}';
    const submit = async (permission: string) => {
      const key = await createWorkspaceApiKey(owner, workspaceId, {
        name: permission,
        permissions: ['PROJECT__WRITE', permission],
      });
      return await ctx.gql(update, { workspaceId, bearerToken: key.apiKey });
    };
    const denied = await submit('WORKSPACE_SERVICE_ACCOUNT__READ');
    expect(denied.body.errors?.[0].extensions.code, denied.text).toBe(
      'FORBIDDEN',
    );
    const allowed = await submit('WORKSPACE_MEMBER__READ');
    expect(allowed.body.errors, allowed.text).toBeUndefined();
    expect(allowed.body.data.projectBulkUpdate.job.id).toBeTruthy();
  }, 40000);

  it('rebuilds public filter aliases for a personal key and restricts other keys', async () => {
    const { createUserApiKey } = createWorkspaceAuthHelpers(ctx);
    const owner = await createAuthenticatedUser('Personal key');
    const { id: workspaceId } = await createWorkspace(owner, 'Personal batch');
    const scope = { workspaceId, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation{item:issueCreate(input:{title:"Due today",dueDate:"2027-03-01"}){id status{id}} other:issueCreate(input:{title:"Tomorrow",dueDate:"2027-03-02"}){id}}',
      scope,
    );
    expect(created.body.errors, created.text).toBeUndefined();
    const { item, other } = created.body.data;
    const writer = await createUserApiKey(owner, {
      name: 'Personal writer',
      permissions: ['ISSUE__WRITE', 'WORKSPACE__READ'],
    });
    const keyScope = { workspaceId, bearerToken: writer.apiKey };
    const result = await ctx.gql(
      'mutation($filter:IssueFilter){issueBulkUpdate(filter:$filter,input:{priority:2}){job{id}}}',
      {
        ...keyScope,
        variables: {
          filter: {
            status_id: { $eq: item.status.id },
            due_date: { $eq: '2027-03-01' },
          },
        },
      },
    );
    expect(result.body.errors, result.text).toBeUndefined();
    const id = result.body.data.issueBulkUpdate.job.id;
    await ctx.startWorker(['bulk', 'job']);
    await expect
      .poll(
        async () =>
          (
            await ctx.gql('query($id:ID!){job(id:$id){status progress}}', {
              ...keyScope,
              variables: { id },
            })
          ).body.data?.job,
        { timeout: 10000 },
      )
      .toEqual({ status: 'COMPLETED', progress: 100 });
    const records = await ctx.gql(
      'query{issues(first:10){edges{node{id priority}}}}',
      scope,
    );
    expect(records.body.data.issues.edges).toEqual(
      expect.arrayContaining([
        { node: { id: item.id, priority: 2 } },
        { node: { id: other.id, priority: null } },
      ]),
    );
    const otherKey = await createUserApiKey(owner, {
      name: 'Separate key',
      permissions: ['ISSUE__WRITE'],
    });
    const hidden = await ctx.gql(
      'query($id:ID!){job(id:$id){id status progress}}',
      {
        workspaceId,
        bearerToken: otherKey.apiKey,
        variables: { id },
      },
    );
    expect(hidden.body.errors?.[0].extensions.code, hidden.text).toBe(
      'FORBIDDEN',
    );
  }, 40000);

  for (const resource of ['issue', 'project'] as const) {
    it(
      resource + ' only restores visible archived rows',
      async () => {
        const owner = await createAuthenticatedUser('Archive viewer');
        const workspace = await createWorkspace(
          owner,
          'Bulk review ' + resource,
        );
        const run = async (
          query: string,
          variables: Record<string, unknown> = {},
        ) => {
          const response = await ctx.gql(query, {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables,
          });
          expect(response.body.errors, response.text).toBeUndefined();
          return response.body.data;
        };
        const field = resource === 'issue' ? 'title' : 'name';
        const { a, b } = await run(
          `mutation {a:${resource}Create(input:{${field}:"visible"}){id} b:${resource}Create(input:{${field}:"trashed"}){id}}`,
        );
        await run(
          `mutation($a:ID!,$b:ID!){a:${resource}Archive(id:$a){id} b:${resource}Archive(id:$b){id} c:${resource}Delete(id:$b)}`,
          { a: a.id, b: b.id },
        );
        const type = resource === 'issue' ? 'IssueFilter' : 'ProjectFilter';
        const archive = { filter: { archived_at: { $ne: null } } };
        const list = `query($filter:${type}){list:${resource}s(first:10,includeArchived:true,filter:$filter){edges{node{id}}}}`;
        expect((await run(list, archive)).list.edges).toEqual([
          { node: { id: a.id } },
        ]);
        const { bulk } = await run(
          `mutation($filter:${type}){bulk:${resource}BulkUnarchive(filter:$filter){job{id name}}}`,
          archive,
        );
        expect(bulk.job.name).toBe(`${resource}-bulk-unarchive`);
        await ctx.startWorker(['bulk', 'job']);
        await expect
          .poll(
            async () =>
              (
                await run('query($id:ID!){job(id:$id){status}}', {
                  id: bulk.job.id,
                })
              ).job.status,
            { timeout: 10000 },
          )
          .toBe('COMPLETED');
        const active = await run(
          `{list:${resource}s(first:10){edges{node{id ${field}}}}}`,
        );
        expect(active.list.edges).toEqual([
          { node: { id: a.id, [field]: 'visible' } },
        ]);
      },
      40000,
    );
  }
});
