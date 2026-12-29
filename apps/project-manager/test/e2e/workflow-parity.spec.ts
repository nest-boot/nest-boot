import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace workflows', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);
  const setup = async () => {
    const user = await createAuthenticatedUser('Workflow Owner');
    const { id: workspaceId } = await createWorkspace(user, 'Workflow');
    const scope = { cookies: user.cookies, workspaceId };
    const statuses = await workspaceIssueStatuses(scope);
    const status = (type: string) => {
      const entry = statuses.find((item) => item.type === type);
      assert(entry);
      return entry.id;
    };
    const request = (query: string) => ctx.gql(query, scope);
    const run = async (query: string) => {
      const response = await request(query);
      expectNoGraphQLErrors(response);
      return response.body.data;
    };
    const issue = async (extra = ''): Promise<string> => {
      const result = await run(
        `mutation { issueCreate(input:{title:"Task", statusId:"${status('UNSTARTED')}" ${extra}}){id} }`,
      );
      return result.issueCreate.id;
    };
    const read = async (id: string) =>
      (
        await run(
          `{issue(id:"${id}"){archivedAt trashedAt canceledAt startedAt completedAt status{type} cycle{id}}}`,
        )
      ).issue;
    const restricted = async (query: string, permissions: string[]) => {
      const key = await createWorkspaceApiKey(user, workspaceId, {
        name: 'Restricted',
        permissions,
      });
      return await ctx.gql(query, { workspaceId, bearerToken: key.apiKey });
    };
    return { run, request, issue, read, status, restricted };
  };

  it('archives only unused statuses and restores issues to an active status of the same type', async () => {
    const { run, request, restricted, status } = await setup();
    const archive = (id: string) =>
      `mutation { issueStatusArchive(id:"${id}") { id archivedAt } }`;
    for (const type of ['DUPLICATE', 'UNSTARTED']) {
      expect(
        (await request(archive(status(type)))).body.errors?.[0].extensions.code,
      ).toBe('CONFLICT');
    }
    const {
      issueStatusCreate: { id },
    }: { issueStatusCreate: { id: string } } = await run(
      'mutation { issueStatusCreate(input:{type:UNSTARTED,name:"Review"}) { id } }',
    );
    const denied = await restricted(archive(id), ['ISSUE_STATUS__READ']);
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const create = `mutation { issueCreate(input:{title:"Review me",statusId:"${id}"}) { id } }`;
    const {
      issueCreate: { id: issueId },
    }: { issueCreate: { id: string } } = await run(create);
    expect((await request(archive(id))).body.errors?.[0].extensions.code).toBe(
      'CONFLICT',
    );
    await run(`mutation { issueArchive(id:"${issueId}") { id } }`);
    const { issueStatusArchive } = await run(archive(id));
    expect(issueStatusArchive.archivedAt).toBeTruthy();
    expect((await run(archive(id))).issueStatusArchive).toEqual(
      issueStatusArchive,
    );
    const list = async (includeArchived: boolean) =>
      (
        await run(
          `{selectedWorkspace {issueStatuses(first:50,query:"Review"${includeArchived ? ',includeArchived:true' : ''}) {edges {node {id}}}}}`,
        )
      ).selectedWorkspace.issueStatuses.edges;
    expect(await list(false)).toEqual([]);
    expect(await list(true)).toEqual([{ node: { id } }]);
    expect((await request(create)).body.errors).toHaveLength(1);
    const update = await request(
      `mutation { issueStatusUpdate(id:"${id}",input:{name:"Changed"}) { id } }`,
    );
    expect(update.body.errors?.[0].extensions.code).toBe('NOT_FOUND');
    const move = await request(
      `mutation { issueStatusMove(id:"${status('UNSTARTED')}",input:{beforeId:"${id}"}) { id } }`,
    );
    expect(move.body.errors).toHaveLength(1);
    const restored = await run(
      `mutation { issueUnarchive(id:"${issueId}") { status { id } } }`,
    );
    expect(restored.issueUnarchive.status.id).toBe(status('UNSTARTED'));
    await run(`mutation { issueStatusUnarchive(id:"${id}") { id } }`);
    expect(await list(false)).toEqual([{ node: { id } }]);
    await run(create);
  });

  it('keeps unknown start time on direct completion and caps estimates on update', async () => {
    const { issue, status, run, read, request } = await setup();
    const id = await issue('estimate:64');
    await run(
      `mutation {issueUpdate(id:"${id}",input:{statusId:"${status('COMPLETED')}"}){id}}`,
    );
    expect(await read(id)).toMatchObject({
      startedAt: null,
      completedAt: expect.any(String),
    });
    for (const estimate of [0, 65]) {
      expect(
        (
          await request(
            `mutation {issueUpdate(id:"${id}",input:{estimate:${estimate}}){id}}`,
          )
        ).body.errors,
      ).toBeTruthy();
    }
  });
  it('checks both endpoints of a project date range', async () => {
    const { run, request } = await setup();
    const dates = 'startDate:"2026-03-05",targetDate:"2026-03-01"';
    expect(
      (
        await request(
          `mutation {projectCreate(input:{name:"Bad",${dates}}){id}}`,
        )
      ).body.errors,
    ).toBeTruthy();
    const {
      projectCreate: { id },
    }: { projectCreate: { id: string } } = await run(
      'mutation {projectCreate(input:{name:"Dates",startDate:"2026-03-05"}){id}}',
    );
    expect(
      (
        await request(
          `mutation {projectUpdate(id:"${id}",input:{targetDate:"2026-03-01"}){id}}`,
        )
      ).body.errors,
    ).toBeTruthy();
  });
  it('blocks open project archive, archives issues on trash and restores independent archives', async () => {
    const { issue, status, run, read, request } = await setup();
    const {
      projectCreate: { id },
    }: { projectCreate: { id: string } } = await run(
      'mutation {projectCreate(input:{name:"Scope"}){id}}',
    );
    const open = await issue(`projectId:"${id}"`);
    const archived = await issue(`projectId:"${id}"`);
    await run(`mutation {issueArchive(id:"${archived}"){id}}`);
    const archive = `mutation {projectArchive(id:"${id}"){id}}`;
    expect((await request(archive)).body.errors?.[0].extensions.code).toBe(
      'CONFLICT',
    );
    expect((await read(open)).archivedAt).toBeNull();
    await run(`mutation {projectDelete(id:"${id}")}`);
    expect(await read(open)).toMatchObject({
      archivedAt: expect.any(String),
      trashedAt: null,
    });
    await run(`mutation {projectUnarchive(id:"${id}"){id}}`);
    expect((await read(open)).archivedAt).toBeNull();
    expect((await read(archived)).archivedAt).toBeNull();
    await run(
      `mutation {issueUpdate(id:"${open}",input:{statusId:"${status('COMPLETED')}"}){id}}`,
    );
    // The independently archived issue is open again and blocks archiving.
    expect((await request(archive)).body.errors?.[0].extensions.code).toBe(
      'CONFLICT',
    );
    await run(
      `mutation {issueUpdate(id:"${archived}",input:{statusId:"${status('COMPLETED')}"}){id}}`,
    );
    await run(archive);
    expect((await read(open)).archivedAt).toBeTruthy();
  });
  it('rolls back project trash and bulk cycle assignment without issue update permission', async () => {
    const { issue, restricted, read, run } = await setup();
    const {
      projectCreate: { id },
    }: { projectCreate: { id: string } } = await run(
      'mutation {projectCreate(input:{name:"Restricted"}){id}}',
    );
    const open = await issue(`projectId:"${id}"`);
    const denied = await restricted(`mutation {projectDelete(id:"${id}")}`, [
      'PROJECT__MANAGE',
    ]);
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    expect(
      (await run(`{project(id:"${id}"){trashedAt}}`)).project.trashedAt,
    ).toBeNull();
    expect((await read(open)).archivedAt).toBeNull();
    const cycleDenied = await restricted(
      'mutation{workspaceSettingsUpdate(input:{cyclesEnabled:true,cycleLockToActive:true,moveUnscheduledToBacklog:false}){settings{cyclesEnabled}}}',
      ['CYCLE__WRITE'],
    );
    expect(cycleDenied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    expect((await read(open)).cycle).toBeNull();
    expect(
      (await run('{currentWorkspace{settings{cyclesEnabled}}}'))
        .currentWorkspace.settings.cyclesEnabled,
    ).toBe(false);
  });
  it('cascades across projects and restores independently archived descendants', async () => {
    const { issue, run, read } = await setup();
    const parent = await issue();
    const {
      projectCreate: { id },
    }: { projectCreate: { id: string } } = await run(
      'mutation {projectCreate(input:{name:"Other"}){id}}',
    );
    const child = await issue(`parentId:"${parent}",projectId:"${id}"`);
    const nested = await issue(`parentId:"${child}"`);
    const separate = await issue(`parentId:"${parent}"`);
    const deleted = await issue(`parentId:"${parent}"`);
    await run(`mutation {issueDelete(id:"${deleted}")}`);
    await run(`mutation {issueArchive(id:"${separate}"){id}}`);
    await run(`mutation {issueArchive(id:"${parent}"){id}}`);
    expect((await read(nested)).archivedAt).toBeTruthy();
    await run(`mutation {issueDelete(id:"${parent}")}`);
    expect((await read(nested)).trashedAt).toBeTruthy();
    await run(`mutation {issueUnarchive(id:"${parent}"){id}}`);
    for (const item of [child, nested]) {
      expect(await read(item)).toMatchObject({
        archivedAt: null,
        trashedAt: null,
      });
    }
    expect((await read(separate)).archivedAt).toBeNull();
    expect((await read(deleted)).trashedAt).toBeTruthy();
  });
  it.each([true, false])(
    'respects both archive sources when parent first is %s',
    async (parentFirst) => {
      const { issue, run, read } = await setup();
      const parent = await issue();
      const project: string = (
        await run('mutation{projectCreate(input:{name:"Shared"}){id}}')
      ).projectCreate.id;
      const child = await issue(`parentId:"${parent}" projectId:"${project}"`);
      const nested = await issue(`parentId:"${child}" projectId:"${project}"`);
      const actions = [
        [
          `issueArchive(id:"${parent}"){id}`,
          `issueUnarchive(id:"${parent}"){id}`,
        ],
        [
          `projectDelete(id:"${project}")`,
          `projectUnarchive(id:"${project}"){id}`,
        ],
      ];
      if (!parentFirst) {
        actions.reverse();
      }
      const [first, second] = actions;
      for (const action of [first[0], second[0], first[1]]) {
        await run(`mutation{${action}}`);
      }
      expect((await read(child)).archivedAt).toBeTruthy();
      expect((await read(nested)).archivedAt).toBeTruthy();
      await run(`mutation{${second[1]}}`);
      expect((await read(nested)).archivedAt).toBeNull();
      expect((await read(child)).archivedAt).toBeNull();
    },
  );

  it('reverses blocks and reopens a duplicate when unlinked', async () => {
    const { issue, run, read, status } = await setup();
    const a = await issue();
    const b = await issue();
    const {
      cyclesEnable: { id: cycleId },
    }: { cyclesEnable: { id: string } } = await run(
      `mutation{cyclesEnable(input:{durationWeeks:1,startDate:"${new Date().toISOString().slice(0, 10)}"}){id}}`,
    );
    await run(
      `mutation{issueUpdate(id:"${a}",input:{cycleId:"${cycleId}"}){id}}`,
    );
    const link = async (source: string, target: string, type: string) =>
      (
        await run(
          `mutation {issueRelationCreate(input:{issueId:"${source}",relatedIssueId:"${target}",type:${type}}){id issue{id}}}`,
        )
      ).issueRelationCreate;
    const original = await link(a, b, 'BLOCKS');
    expect(await link(b, a, 'BLOCKS')).toMatchObject({
      id: original.id,
      issue: { id: b },
    });
    const duplicate: { id: string } = await link(a, b, 'DUPLICATE');
    expect(await read(a)).toMatchObject({
      cycle: { id: cycleId },
      canceledAt: expect.any(String),
    });
    await run(`mutation {issueRelationDelete(id:"${duplicate.id}")}`);
    expect(await read(a)).toMatchObject({
      status: { type: 'BACKLOG' },
      canceledAt: null,
      cycle: { id: cycleId },
    });
    const history = await run(
      `{issue(id:"${a}"){history(first:1){edges{node{cycleId statusId canceledAt changedFields}}}}}`,
    );
    expect(history.issue.history.edges[0].node).toMatchObject({
      statusId: status('BACKLOG'),
      cycleId,
      canceledAt: null,
      changedFields: expect.arrayContaining(['status', 'canceledAt']),
    });
    await link(a, b, 'DUPLICATE');
    await run(
      `mutation { issueUpdate(id:"${a}",input:{statusId:"${status('CANCELED')}"}){id} }`,
    );
    const afterCancel = await run(
      `{issue(id:"${a}"){relations(first:5){edges{node{type}}}}}`,
    );
    expect(afterCancel.issue.relations.edges).toEqual([]);
    expect((await read(a)).status.type).toBe('CANCELED');
  });
});
