import {
  expectNoGraphQLErrors,
  type PostgresE2eContext,
} from './postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from './workspace-auth.fixture.js';

/**
 * Simulates elapsed days in a UTC test workspace, including recorded
 * boundaries and the revisions used to reconstruct earlier reports.
 * @param ctx - PostgreSQL test server.
 * @param workspace - Isolated workspace ID.
 * @param days - Whole days to advance.
 */
export async function advanceCycleDays(
  ctx: PostgresE2eContext,
  workspace: string,
  days: number,
) {
  const { em } = ctx.migrationOrm;
  await em.execute(
    `update cycle set start_date=start_date-?::int, end_date=end_date-?::int,
       started_at=started_at-?::int*interval '1 day',
       closed_at=closed_at-?::int*interval '1 day'
     where workspace_id=?`,
    [days, days, days, days, workspace],
  );
  await em.execute(
    "update issue_history set created_at=created_at-?::int*interval '1 day' where workspace_id=?",
    [days, workspace],
  );
}

/**
 * Creates isolated workspaces with a controllable weekly cycle schedule.
 * @param ctx - Real PostgreSQL and worker test context.
 * @returns Setup function for one independent scenario.
 */
export function cycleAutomationSetup(ctx: PostgresE2eContext) {
  const { gql, runRetentionSchedules } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  return async () => {
    const owner = await createAuthenticatedUser('Automation owner');
    const workspace = await createWorkspace(owner, 'Automation');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const statuses = await workspaceIssueStatuses(scope);
    const statusId = (type: string) => {
      const status = statuses.find((item) => item.type === type);
      assert(status);
      return status.id;
    };
    const request = async (
      query: string,
      variables: Record<string, unknown> = {},
    ) => {
      const result = await gql(query, { ...scope, variables });
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const read = async () =>
      (
        await request(`{currentWorkspace {
      activeCycle { id number }
      cycles(first: 4, orderBy: {field: NUMBER, direction: ASC}) { edges { node { id number } } }
      settings { cycleIssueAutoAssignStarted cycleIssueAutoAssignCompleted cycleLockToActive }
    }}`)
      ).currentWorkspace;
    const save = async (input: Record<string, unknown>) =>
      (
        await request(
          `mutation ($input: WorkspaceSettingsUpdateInput!) {
      workspaceSettingsUpdate(input:$input) { settings { cycleIssueAutoAssignStarted cycleIssueAutoAssignCompleted cycleLockToActive } }
    }`,
          { input },
        )
      ).workspaceSettingsUpdate.settings;
    const create = async (type: string, cycleId?: string) =>
      (
        await request(
          `mutation ($input: IssueCreateInput!) {
      issueCreate(input:$input) {id cycle { number } }
    }`,
          { input: { title: type, statusId: statusId(type), cycleId } },
        )
      ).issueCreate;
    const edit = async (id: string, input: Record<string, unknown>) =>
      (
        await request(
          `mutation ($id:ID!, $input: IssueUpdateInput!) {
      issueUpdate(id:$id,input:$input) {id cycle {number} }
    }`,
          { id, input },
        )
      ).issueUpdate;
    const get = async (id: string) =>
      (
        await request(
          `query ($id:ID!) {
      issue(id:$id) {status {type} cycle {number} startedAt }
    }`,
          { id },
        )
      ).issue;
    const shift = async (days: number, runWorker = true) => {
      await advanceCycleDays(ctx, workspace.id, days);
      if (runWorker) {
        await runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
      }
    };
    const start = async (options: Record<string, unknown> = {}) => {
      await save({ cycleCooldownTime: 1, ...options });
      await request(
        'mutation($input:CyclesEnableInput!){cyclesEnable(input:$input){id}}',
        {
          input: {
            startDate: new Date().toISOString().slice(0, 10),
            durationWeeks: 1,
          },
        },
      );
    };
    return { request, read, save, create, edit, get, shift, start, statusId };
  };
}
