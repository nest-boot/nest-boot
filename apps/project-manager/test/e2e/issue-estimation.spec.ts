import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace issue estimation', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace, createWorkspaceApiKey } =
    createWorkspaceAuthHelpers(ctx);
  const setup = async () => {
    const owner = await createAuthenticatedUser('Estimator');
    const workspace = await createWorkspace(owner, 'Estimates');
    const request = (query: string) =>
      ctx.gql(query, { workspaceId: workspace.id, cookies: owner.cookies });
    const run = async (query: string) => {
      const result = await request(query);
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const fields =
      'issueEstimationType issueEstimationAllowZero issueEstimationExtended defaultIssueEstimate issueEstimationScale';
    const configure = async (input: string) =>
      (
        await run(
          `mutation{workspaceSettingsUpdate(input:{${input}}){settings{${fields}}}}`,
        )
      ).workspaceSettingsUpdate.settings;
    const create = async (
      value: number | null,
    ): Promise<{ id: string; estimate: number | null }> =>
      (
        await run(
          `mutation{issueCreate(input:{title:"Work",estimate:${String(value)}}){id estimate}}`,
        )
      ).issueCreate;
    return { request, run, fields, configure, create, owner, workspace };
  };
  it('applies the workspace scale to issue writers without granting access to settings', async () => {
    const { owner, workspace, configure } = await setup();
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Issue writer',
      permissions: ['ISSUE__WRITE'],
    });
    const options = { workspaceId: workspace.id, bearerToken: key.apiKey };
    await configure('issueEstimationType:EXPONENTIAL');
    const change = await ctx.gql(
      'mutation{workspaceSettingsUpdate(input:{issueEstimationAllowZero:true}){settings{issueEstimationAllowZero}}}',
      options,
    );
    expect(change.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const issue = await ctx.gql(
      'mutation{issueCreate(input:{title:"Estimate",estimate:6}){estimate}}',
      options,
    );
    expectNoGraphQLErrors(issue);
    expect(issue.body.data.issueCreate.estimate).toBe(8);
  });
  it('maps create and update to the nearest point, breaking ties upward and capping at the last level', async () => {
    const { configure, create, run } = await setup();
    for (const [type, scale, mid, rounded] of [
      ['LINEAR', [1, 2, 3, 4, 5, 6, 7], 4, 4],
      ['FIBONACCI', [1, 2, 3, 5, 8, 13, 21], 4, 5],
      ['EXPONENTIAL', [1, 2, 4, 8, 16, 32, 64], 6, 8],
      ['T_SHIRT', [1, 2, 3, 5, 8, 13, 21], 4, 5],
    ] as const) {
      const settings = await configure(
        `issueEstimationType:${type},issueEstimationExtended:false`,
      );
      expect(settings.issueEstimationScale).toEqual(scale.slice(0, 5));
      const issue = await create(mid);
      expect(issue.estimate).toBe(rounded);
      expect((await create(64)).estimate).toBe(scale[4]);
      expect(
        (await configure('issueEstimationExtended:true')).issueEstimationScale,
      ).toEqual(scale);
      expect(
        (
          await run(
            `mutation{issueUpdate(id:"${issue.id}",input:{estimate:64}){estimate}}`,
          )
        ).issueUpdate.estimate,
      ).toBe(scale[6]);
    }
  });
  it('revalidates stored points on edit and distinguishes explicit zero, null and omission', async () => {
    const { request, run, fields, configure, create } = await setup();
    expect(
      (await run(`{currentWorkspace{settings{${fields}}}}`)).currentWorkspace
        .settings,
    ).toEqual({
      issueEstimationType: 'NOT_USED',
      issueEstimationAllowZero: false,
      issueEstimationExtended: false,
      defaultIssueEstimate: 1,
      issueEstimationScale: [],
    });
    const { id, estimate } = await create(11);
    expect(estimate).toBe(11);
    const update = (input: string) =>
      `mutation{issueUpdate(id:"${id}",input:{${input}}){estimate}}`;
    await configure('issueEstimationType:FIBONACCI');
    expect((await run(`{issue(id:"${id}"){estimate}}`)).issue.estimate).toBe(
      11,
    );
    expect((await run(update('title:"Rescale"'))).issueUpdate.estimate).toBe(8);
    await configure('issueEstimationExtended:true');
    expect((await run(update('estimate:21'))).issueUpdate.estimate).toBe(21);
    await configure('issueEstimationExtended:false');
    expect((await run(update('title:"Shrink"'))).issueUpdate.estimate).toBe(8);
    expect((await run(update('estimate:6'))).issueUpdate.estimate).toBe(5);
    expect((await request(update('estimate:0'))).body.errors).toBeTruthy();
    expect(
      (await configure('issueEstimationAllowZero:true,defaultIssueEstimate:0'))
        .issueEstimationScale,
    ).toEqual([0, 1, 2, 3, 5, 8]);
    expect((await run(update('estimate:0'))).issueUpdate.estimate).toBe(0);
    await configure('issueEstimationAllowZero:false');
    expect((await run(`{issue(id:"${id}"){estimate}}`)).issue.estimate).toBe(0);
    expect((await run(update('title:"Zero"'))).issueUpdate.estimate).toBe(1);
    expect(
      (await run(update('estimate:null'))).issueUpdate.estimate,
    ).toBeNull();
    await configure(
      'issueEstimationType:NOT_USED,issueEstimationAllowZero:true',
    );
    await run(update('estimate:0'));
    await configure('issueEstimationAllowZero:false');
    expect((await run(update('title:"Disabled"'))).issueUpdate.estimate).toBe(
      0,
    );
    for (const bad of [
      'issueEstimationType:UNKNOWN',
      'issueEstimationType:"LINEAR"',
      'issueEstimationType:linear',
      'defaultIssueEstimate:2',
      'defaultIssueEstimate:0.5',
      'issueEstimationExtended:null',
    ]) {
      expect(
        (
          await request(
            `mutation{workspaceSettingsUpdate(input:{${bad}}){settings{cyclesEnabled}}}`,
          )
        ).body.errors,
      ).toBeTruthy();
    }
  });
});
