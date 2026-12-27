import { setupAgentTools } from '../agent-tools.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const fields = `id type score status autoApplied reviewedBy{id} dismissalReason suggestedLabel{id} suggestedAssignee{id} suggestedIssue{id} suggestedProject{id}
reasons{text references{type id label title}}`;
const generate = `mutation($id:ID!) {
  issueSuggestionsGenerate(issueId:$id) {
    autoApplied { id type suggestedLabel{id name} suggestedIssue{id number title} suggestedProject{id name} suggestedAssignee{id name} }
    issue {
      id status{type} assignee{id} project{id}
      suggestions(first:20) { enabledTypes autoApplyTypes edges{node{${fields}}} }
    }
  }
}`;
const accept =
  'mutation($id:ID!){issueSuggestionAccept(id:$id){id status issue{id status{type} project{id} assignee{id}}}}';
const dismiss =
  'mutation($id:ID!){issueSuggestionDismiss(id:$id,dismissalReason:"  not useful  "){id status reviewedBy{id} autoApplied dismissalReason}}';
const reasons = [{ text: 'Same area', references: [] }];

describe('Issue suggestions (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    addWorkspaceMember,
    setWorkspaceMemberPermissions,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);
  /**
   * @returns Isolated review scope, proposals and operations.
   */
  async function setup() {
    const { owner, workspace, home, other, foreign } =
      await setupAgentTools(ctx);
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const seed = await gql(
      `mutation{
     report:issueCreate(input:{title:"Payment timeout"}){id createdBy{id}}
     first:issueLabelCreate(input:{name:"Billing",color:"#222222"}){id}
     second:issueLabelCreate(input:{name:"Incident",color:"#333333"}){id}
   }`,
      scope,
    );
    expectNoGraphQLErrors(seed);
    const { report, first, second } = seed.body.data;
    const id = report.id as string;
    const run = (query: string, target = id) =>
      gql(query, { ...scope, variables: { id: target } });
    const review = (suggestions: unknown[]) => {
      ctx.agentModel.reviews.set(id, () =>
        Promise.resolve(JSON.stringify({ suggestions })),
      );
      return run(generate);
    };
    /**
     * @param status - Requested review status.
     * @returns Stored suggestions in the selected status.
     */
    async function rows(status = 'ACTIVE') {
      const response = await run(
        `query($id:ID!){issue(id:$id){suggestions(first:20,status:${status}){edges{node{${fields}}}}}}`,
      );
      expectNoGraphQLErrors(response);
      return response.body.data.issue.suggestions.edges.map(
        ({ node }: { node: { id: string } }) => node,
      ) as {
        id: string;
        type: string;
        score: number;
        suggestedLabel: { id: string } | null;
        suggestedAssignee: { id: string } | null;
      }[];
    }
    const label = {
      type: 'LABEL',
      score: 75,
      labelId: first.id as string,
      reasons,
    };
    const project = {
      type: 'PROJECT',
      score: 69,
      projectId: home.projectId,
      reasons,
    };
    const assignee = {
      type: 'ASSIGNEE',
      score: 90,
      assigneeId: report.createdBy.id as string,
      reasons,
    };
    const similar = {
      type: 'SIMILAR_ISSUE',
      score: 95,
      suggestedIssueId: home.issueId,
      reasons,
    };
    return {
      id,
      scope,
      home,
      other,
      foreign,
      owner,
      run,
      review,
      rows,
      label,
      project,
      assignee,
      similar,
      secondId: second.id as string,
    };
  }

  it('auto-applies only the highest ranked label in an empty single-select group and preserves that choice', async () => {
    const { run, review, label, secondId } = await setup();
    expectNoGraphQLErrors(
      await run(`mutation {
      issueLabelCreate(input:{name:"Area",isGroup:true,groupType:SINGLE_SELECT,childIds:["${label.labelId}","${secondId}"]}){id}
      workspaceSettingsUpdate(input:{triageIntelligenceLabelMode:AUTO_APPLY}){settings{triageIntelligenceLabelMode}}
    }`),
    );
    const preferred = { ...label, labelId: secondId, score: 90 };
    const result = await review([label, preferred]);
    expectNoGraphQLErrors(result);
    expect(result.body.data.issueSuggestionsGenerate.autoApplied).toMatchObject(
      [{ suggestedLabel: { id: secondId } }],
    );
    const next = await review([label]);
    expectNoGraphQLErrors(next);
    expect(next.body.data.issueSuggestionsGenerate.autoApplied).toEqual([]);
    const saved = await run('query($id:ID!){issue(id:$id){labelIds}}');
    expect(saved.body.data.issue.labelIds).toEqual([secondId]);
  });

  it('hides pending suggestions when a label is retired', async () => {
    const { run, review, label, rows } = await setup();
    expectNoGraphQLErrors(await review([label]));
    expect(await rows()).toHaveLength(1);
    expectNoGraphQLErrors(
      await run(
        'mutation($id:ID!){issueLabelRetire(id:$id){id}}',
        label.labelId,
      ),
    );
    expect(await rows()).toEqual([]);
  });

  it('auto-applies the highest-scoring owner, project, labels and related links while duplicates wait for confirmation', async () => {
    const {
      run,
      rows,
      review,
      owner,
      scope,
      assignee,
      project,
      label,
      secondId,
      similar,
    } = await setup();
    const reviewer = await createAuthenticatedUser('Alternative owner');
    const member = await addWorkspaceMember(
      owner,
      scope.workspaceId,
      reviewer.email,
    );
    const configured = await run(`mutation { workspaceSettingsUpdate(input: {
      triageIntelligenceAssigneeMode:AUTO_APPLY
      triageIntelligenceProjectMode:AUTO_APPLY
      triageIntelligenceLabelMode:AUTO_APPLY
      triageIntelligenceRelatedIssueMode:AUTO_APPLY
    }){settings{triageIntelligenceSimilarIssueMode}} }`);
    expectNoGraphQLErrors(configured);
    expect(
      configured.body.data.workspaceSettingsUpdate.settings
        .triageIntelligenceSimilarIssueMode,
    ).toBe('SUGGEST');
    const proposals = [
      { ...assignee, assigneeId: member.id, score: 35 },
      assignee,
      project,
      label,
      { ...label, labelId: secondId },
      { ...label, score: 20 },
      { ...similar, type: 'RELATED_ISSUE' },
      similar,
    ];
    const response = await review(proposals);
    expectNoGraphQLErrors(response);
    const result = response.body.data.issueSuggestionsGenerate;
    expect(result.autoApplied.map((row: { type: string }) => row.type)).toEqual(
      ['RELATED_ISSUE', 'ASSIGNEE', 'LABEL', 'LABEL', 'PROJECT'],
    );
    expect(result.issue).toMatchObject({
      assignee: { id: assignee.assigneeId },
      project: { id: project.projectId },
    });
    expect(result.issue.suggestions.autoApplyTypes.sort()).toEqual([
      'ASSIGNEE',
      'LABEL',
      'PROJECT',
      'RELATED_ISSUE',
    ]);
    const saved = await run(`query($id:ID!) {issue(id:$id){
      assignee{id} project{id} labels(first:10){edges{node{id}}}
      relations(first:10){edges{node{type}}} inverseRelations(first:10){edges{node{type}}}
    }}`);
    expectNoGraphQLErrors(saved);
    const issue = saved.body.data.issue;
    expect(issue.assignee.id).toBe(assignee.assigneeId);
    expect(issue.project.id).toBe(project.projectId);
    expect(issue.labels.edges).toHaveLength(2);
    expect([...issue.relations.edges, ...issue.inverseRelations.edges]).toEqual(
      [{ node: { type: 'RELATED' } }],
    );
    const accepted = await rows('ACCEPTED');
    expect(accepted).toHaveLength(5);
    for (const row of accepted) {
      expect(row).toMatchObject({ autoApplied: true, reviewedBy: null });
    }
    const again = await review(proposals);
    expectNoGraphQLErrors(again);
    expect(again.body.data.issueSuggestionsGenerate.autoApplied).toEqual([]);
    const active = await rows();
    expect(active).toMatchObject([
      { type: 'SIMILAR_ISSUE', autoApplied: false, reviewedBy: null },
    ]);
    expectNoGraphQLErrors(await run(accept, active[0].id));
    expect(await rows('ACCEPTED')).toContainEqual(
      expect.objectContaining({
        id: active[0].id,
        autoApplied: false,
        reviewedBy: { id: assignee.assigneeId },
      }),
    );
  });

  it('automatically marks one duplicate, supersedes other routing, and allows unlinking', async () => {
    const { id, run, review, rows, similar, assignee, project, label } =
      await setup();
    expectNoGraphQLErrors(await review([label]));
    const setupResult = await run(`mutation {
      alternative:issueCreate(input:{title:"Another report"}){id}
      workspaceSettingsUpdate(input:{
        triageIntelligenceSimilarIssueMode:AUTO_APPLY
        triageIntelligenceRelatedIssueMode:AUTO_APPLY
        triageIntelligenceLabelMode:AUTO_APPLY
        triageIntelligenceAssigneeMode:AUTO_APPLY
        triageIntelligenceProjectMode:AUTO_APPLY
      }){settings{triageIntelligenceSimilarIssueMode}}
    }`);
    expectNoGraphQLErrors(setupResult);
    expect(
      setupResult.body.data.workspaceSettingsUpdate.settings
        .triageIntelligenceSimilarIssueMode,
    ).toBe('AUTO_APPLY');
    const alternative = setupResult.body.data.alternative.id as string;
    const result = await review([
      { ...label, score: 100 },
      assignee,
      project,
      { ...similar, type: 'RELATED_ISSUE', score: 99 },
      { ...similar, suggestedIssueId: id, score: 100 },
      { ...similar, suggestedIssueId: alternative, score: 70 },
      similar,
    ]);
    expectNoGraphQLErrors(result);
    expect(result.body.data.issueSuggestionsGenerate).toMatchObject({
      autoApplied: [
        {
          type: 'SIMILAR_ISSUE',
          suggestedIssue: { id: similar.suggestedIssueId },
        },
      ],
      issue: {
        status: { type: 'DUPLICATE' },
        assignee: null,
        project: null,
        suggestions: { edges: [] },
      },
    });
    expect(await rows('ACCEPTED')).toMatchObject([
      {
        type: 'SIMILAR_ISSUE',
        autoApplied: true,
        reviewedBy: null,
        score: 95,
      },
    ]);
    expect(await rows('STALE')).toMatchObject([{ type: 'LABEL' }]);
    const persisted = await run(`query($id:ID!){issue(id:$id){
      status{type} assignee{id} project{id} labels(first:5){edges{node{id}}}
      relations(first:5){edges{node{id type relatedIssue{id}}}}
      inverseRelations(first:5){edges{node{id}}}
    }}`);
    expectNoGraphQLErrors(persisted);
    const issue = persisted.body.data.issue;
    expect(issue).toMatchObject({
      status: { type: 'DUPLICATE' },
      assignee: null,
      project: null,
      labels: { edges: [] },
      relations: {
        edges: [
          {
            node: {
              type: 'DUPLICATE',
              relatedIssue: { id: similar.suggestedIssueId },
            },
          },
        ],
      },
      inverseRelations: { edges: [] },
    });
    expectNoGraphQLErrors(
      await run(
        'mutation($id:ID!){issueRelationDelete(id:$id)}',
        issue.relations.edges[0].node.id,
      ),
    );
    const restored = await run('query($id:ID!){issue(id:$id){status{type}}}');
    expect(restored.body.data.issue.status.type).toBe('BACKLOG');
    const next = await review([{ ...similar, suggestedIssueId: id }, label]);
    expectNoGraphQLErrors(next);
    expect(next.body.data.issueSuggestionsGenerate.autoApplied).toMatchObject([
      { type: 'LABEL' },
    ]);
  });

  it('keeps types independent and skips the model when all types are disabled', async () => {
    const { id, run, review, rows, project, label, assignee, other } =
      await setup();
    expectNoGraphQLErrors(await review([project]));
    const [old] = await rows();
    expectNoGraphQLErrors(
      await run(`mutation {workspaceSettingsUpdate(input:{
      triageIntelligenceProjectMode:DISABLED triageIntelligenceAssigneeMode:AUTO_APPLY
    }){settings{triageIntelligenceProjectMode}}}`),
    );
    expect(await rows()).toEqual([]);
    expect((await run(accept, old.id)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    const result = await review([
      { ...project, projectId: other.projectId },
      label,
      assignee,
    ]);
    expectNoGraphQLErrors(result);
    expect(
      result.body.data.issueSuggestionsGenerate.issue.suggestions.enabledTypes,
    ).not.toContain('PROJECT');
    expect(await rows()).toMatchObject([{ type: 'LABEL' }]);
    expect(await rows('ACCEPTED')).toMatchObject([{ type: 'ASSIGNEE' }]);
    expectNoGraphQLErrors(
      await run(`mutation {workspaceSettingsUpdate(input:{
      triageIntelligenceLabelMode:DISABLED triageIntelligenceAssigneeMode:DISABLED
      triageIntelligenceRelatedIssueMode:DISABLED triageIntelligenceSimilarIssueMode:DISABLED
    }){settings{triageIntelligenceProjectMode}}}`),
    );
    const model = vi.fn(async () => JSON.stringify({ suggestions: [] }));
    ctx.agentModel.reviews.set(id, model);
    expect((await run(generate)).body.errors[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    expect(model).not.toHaveBeenCalled();
    expect(await rows('ACCEPTED')).toMatchObject([{ type: 'ASSIGNEE' }]);
  });

  it('rejects stale reviews after mode changes and rolls back the whole review on invalid targets', async () => {
    const { id, run, review, rows, project, label, other } = await setup();
    expectNoGraphQLErrors(await review([project]));
    const before = await rows();
    ctx.agentModel.reviews.set(id, async () => {
      expectNoGraphQLErrors(
        await run(
          'mutation {workspaceSettingsUpdate(input:{triageIntelligenceLabelMode:AUTO_APPLY}){settings{triageIntelligenceLabelMode}}}',
        ),
      );
      return JSON.stringify({ suggestions: [label] });
    });
    expect((await run(generate)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    expect(
      (await review([label, { ...project, projectId: other.projectId }])).body
        .errors,
    ).toBeDefined();
    expect(await rows()).toEqual(before);
    expect(await rows('ACCEPTED')).toEqual([]);
    expect(
      (
        await run(
          'query($id:ID!){issue(id:$id){labels(first:1){edges{node{id}}}}}',
        )
      ).body.data.issue.labels.edges,
    ).toEqual([]);
  });

  it('records the deciding member on manual reviews and respects member visibility without confusing a hidden reviewer with automation', async () => {
    const { id, owner, scope, review, rows, similar } = await setup();
    const user = await createAuthenticatedUser('Suggestion reviewer');
    const member = await addWorkspaceMember(
      owner,
      scope.workspaceId,
      user.email,
    );
    await setWorkspaceMemberPermissions(owner, scope.workspaceId, member.id, [
      'ISSUE__READ',
      'ISSUE__WRITE',
    ]);
    const denied = await gql(
      'mutation{workspaceSettingsUpdate(input:{triageIntelligenceLabelMode:AUTO_APPLY}){settings{triageIntelligenceLabelMode}}}',
      {
        cookies: user.cookies,
        workspaceId: scope.workspaceId,
      },
    );
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const related = { ...similar, type: 'RELATED_ISSUE' };
    expectNoGraphQLErrors(await review([similar, related]));
    for (const row of await rows()) {
      expectNoGraphQLErrors(
        await gql(row.type === 'RELATED_ISSUE' ? accept : dismiss, {
          cookies: user.cookies,
          workspaceId: scope.workspaceId,
          variables: { id: row.id },
        }),
      );
    }
    for (const status of ['ACCEPTED', 'DISMISSED']) {
      expect(await rows(status)).toMatchObject([
        { reviewedBy: { id: member.id }, autoApplied: false },
      ]);
    }
    const reader = await createWorkspaceApiKey(owner, scope.workspaceId, {
      name: 'Issue reader',
      permissions: ['ISSUE__READ'],
    });
    const query =
      'query($id:ID!){issue(id:$id){suggestions(first:1,status:ACCEPTED){edges{node{reviewedBy{id} autoApplied}}}}}';
    const read = await gql(query, {
      workspaceId: scope.workspaceId,
      bearerToken: reader.apiKey,
      variables: { id },
    });
    expectNoGraphQLErrors(read);
    expect(read.body.data.issue.suggestions.edges).toEqual([
      { node: { reviewedBy: null, autoApplied: false } },
    ]);
  });

  it('applies just the selected label and one competing owner, keeping independent actions', async () => {
    const { review, rows, run, scope, owner, label, assignee, secondId, home } =
      await setup();
    const user = await createAuthenticatedUser('Another owner');
    const member = await addWorkspaceMember(
      owner,
      scope.workspaceId,
      user.email,
    );
    const evidence = {
      ...label,
      reasons: [
        {
          text: 'Previous report',
          references: [{ type: 'ISSUE', id: home.issueId }],
        },
      ],
    };
    const result = await review([
      evidence,
      label,
      { ...label, labelId: secondId },
      assignee,
      { ...assignee, assigneeId: member.id },
    ]);
    expectNoGraphQLErrors(result);
    const active = await rows();
    expect(active.map((row) => row.score)).toEqual([90, 90, 75, 75]);
    const first = active.find(
      (row) => row.suggestedLabel?.id === label.labelId,
    );
    assert.isDefined(first);
    expect(first).toMatchObject({
      reasons: [
        {
          text: 'Previous report',
          references: [{ id: home.issueId, title: 'Workspace release' }],
        },
      ],
    });
    expectNoGraphQLErrors(await run(accept, first.id));
    const decisions = await Promise.all(
      active
        .filter((row) => row.suggestedAssignee)
        .map((row) => run(accept, row.id)),
    );
    expect(decisions.filter((result) => result.body.data)).toHaveLength(1);
    expect(
      decisions.find((result) => result.body.errors)?.body.errors[0].extensions
        .code,
    ).toBe('CONFLICT');
    expect(await rows()).toMatchObject([{ suggestedLabel: { id: secondId } }]);
    expect(await rows('STALE')).toHaveLength(1);
    expect(await rows('ACCEPTED')).toHaveLength(2);
    const saved = await run(
      'query($id:ID!){issue(id:$id){assignee{id} labels(first:10){edges{node{id}}}}}',
    );
    expect(saved.body.data.issue.labels.edges).toEqual([
      { node: { id: label.labelId } },
    ]);
    expect(saved.body.data.issue.assignee.id).toBe(
      (await rows('ACCEPTED')).find((row) => row.suggestedAssignee)
        ?.suggestedAssignee?.id,
    );
  });

  it('in suggest mode, converts related into duplicate only on explicit acceptance and invalidates remaining rows', async () => {
    const { review, rows, run, similar, label, id } = await setup();
    const related = { ...similar, type: 'RELATED_ISSUE' };
    expectNoGraphQLErrors(
      await review([
        similar,
        related,
        label,
        { ...related, suggestedIssueId: id },
      ]),
    );
    const active = await rows();
    expect(active).toHaveLength(3);
    const relatedRow = active.find((row) => row.type === 'RELATED_ISSUE');
    const similarRow = active.find((row) => row.type === 'SIMILAR_ISSUE');
    assert.isDefined(relatedRow);
    assert.isDefined(similarRow);
    expectNoGraphQLErrors(await run(accept, relatedRow.id));
    expect(await rows()).toHaveLength(2);
    const accepted = await run(accept, similarRow.id);
    expectNoGraphQLErrors(accepted);
    expect(accepted.body.data.issueSuggestionAccept.issue.status.type).toBe(
      'DUPLICATE',
    );
    expect(await rows()).toEqual([]);
    expect(await rows('STALE')).toMatchObject([{ type: 'LABEL' }]);
  });

  it('filters targets before pagination and hides reasons backed by inaccessible projects', async () => {
    const { owner, scope, id, project, similar, review, rows } = await setup();
    const referenced = {
      ...similar,
      score: 45,
      reasons: [
        {
          text: 'Restricted context',
          references: [{ type: 'PROJECT', id: project.projectId }],
        },
      ],
    };
    expectNoGraphQLErrors(await review([project, referenced]));
    const reader = await createWorkspaceApiKey(owner, scope.workspaceId, {
      name: 'Issue only',
      permissions: ['ISSUE__READ'],
    });
    const limited = await gql(
      'query($id:ID!){issue(id:$id){suggestions(first:1){edges{node{type reasons{text references{id}}}} pageInfo{hasNextPage}}}}',
      {
        workspaceId: scope.workspaceId,
        bearerToken: reader.apiKey,
        variables: { id },
      },
    );
    expectNoGraphQLErrors(limited);
    expect(limited.body.data.issue.suggestions).toEqual({
      edges: [{ node: { type: 'SIMILAR_ISSUE', reasons: [] } }],
      pageInfo: { hasNextPage: false },
    });
    expect(await rows()).toMatchObject([
      { type: 'PROJECT' },
      { type: 'SIMILAR_ISSUE', reasons: [{ text: 'Restricted context' }] },
    ]);
  });

  it('protects existing results against invalid output, foreign IDs, unauthorized decisions and late responses', async () => {
    const {
      id,
      owner,
      scope,
      foreign,
      other,
      review,
      rows,
      run,
      project,
      label,
    } = await setup();
    expectNoGraphQLErrors(await review([project]));
    const [current] = await rows();
    const reader = await createWorkspaceApiKey(owner, scope.workspaceId, {
      name: 'Reviewer',
      permissions: ['ISSUE__READ'],
    });
    const denied = await gql(accept, {
      workspaceId: scope.workspaceId,
      bearerToken: reader.apiKey,
      variables: { id: current.id },
    });
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const outside = await gql(dismiss, {
      ...scope,
      workspaceId: foreign.id,
      variables: { id: current.id },
    });
    expect(outside.body.errors[0].extensions.code).toBe('NOT_FOUND');
    ctx.agentModel.reviews.set(id, () =>
      Promise.resolve('The model could not finish the review.'),
    );
    const malformed = await run(generate);
    expect(malformed.body.errors?.[0].message).toBe('Invalid triage review');
    expect(await rows()).toEqual([current]);
    for (const invalid of [
      { ...label, score: 101 },
      { ...label, projectId: project.projectId },
    ]) {
      const rejected = await review([invalid]);
      expect(rejected.body.errors?.[0].message).toBe('Invalid triage review');
      expect(await rows()).toEqual([current]);
    }
    for (const invalid of [
      { ...project, projectId: other.projectId },
      {
        ...label,
        reasons: [
          {
            text: 'Private',
            references: [{ type: 'ISSUE', id: other.issueId }],
          },
        ],
      },
    ]) {
      expect((await review([invalid])).body.errors).toBeDefined();
      expect(await rows()).toEqual([current]);
    }
    ctx.agentModel.reviews.set(id, async () => {
      const edited = await run(
        'mutation($id:ID!){issueUpdate(id:$id,input:{title:"Manual edit"}){id}}',
      );
      expectNoGraphQLErrors(edited);
      return JSON.stringify({ suggestions: [label] });
    });
    expect((await run(generate)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    expect(await rows()).toEqual([current]);
    const dismissed = await run(dismiss, current.id);
    expect(dismissed.body.data.issueSuggestionDismiss).toMatchObject({
      status: 'DISMISSED',
      dismissalReason: 'not useful',
      reviewedBy: { id: expect.any(String) },
      autoApplied: false,
    });
    expect((await run(accept, current.id)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    expectNoGraphQLErrors(await review([project]));
    expect((await rows())[0].id).not.toBe(current.id);
    expectNoGraphQLErrors(await review([]));
    expect(await rows()).toEqual([]);
    expect(await rows('DISMISSED')).toHaveLength(1);
  });

  it('serializes acceptance against dismissal and respects manual edits', async () => {
    const { review, rows, run, label, project } = await setup();
    expectNoGraphQLErrors(await review([label, project]));
    expectNoGraphQLErrors(
      await run(
        `mutation($id:ID!){issueUpdate(id:$id,input:{labelIdsToAdd:["${label.labelId}"]}){id}}`,
      ),
    );
    expect(await rows('STALE')).toMatchObject([{ type: 'LABEL' }]);
    const [current] = await rows();
    const results = await Promise.all([
      run(accept, current.id),
      run(dismiss, current.id),
    ]);
    expect(
      results.filter((r) => r.body.errors?.[0].extensions.code === 'CONFLICT'),
    ).toHaveLength(1);
    const saved = await run('query($id:ID!){issue(id:$id){project{id}}}');
    expect(saved.body.data.issue.project).toEqual(
      (await rows('ACCEPTED')).length ? { id: project.projectId } : null,
    );
    expect(await rows()).toEqual([]);
  });
});
