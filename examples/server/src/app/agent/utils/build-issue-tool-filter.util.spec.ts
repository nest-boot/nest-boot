import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';

import { buildIssueToolFilter } from './build-issue-tool-filter.util.js';

describe('buildIssueToolFilter', () => {
  const stateId = '01900000-0000-7000-8000-000000000001';
  const assigneeId = '01900000-0000-7000-8000-000000000002';
  const projectId = '01900000-0000-7000-8000-000000000003';
  const labelId = '01900000-0000-7000-8000-000000000004';
  const createdById = '01900000-0000-7000-8000-000000000005';
  const parentId = '01900000-0000-7000-8000-000000000006';

  it('returns undefined when no filter fields are supplied', () => {
    expect(buildIssueToolFilter({})).toBeUndefined();
    expect(
      buildIssueToolFilter({ projectId }, { includeProject: false }),
    ).toBeUndefined();
  });

  it('maps scalar, nullable, relation, and label filters through Issue filter schema', () => {
    const parsed = buildIssueToolFilter({
      number: 12,
      stateId,
      stateType: WorkflowStateType.STARTED,
      assigneeId: null,
      projectId,
      parentId,
      labelId,
      createdById,
      priority: 2,
      estimate: 5,
    });

    expect(parsed).toEqual({
      number: { $eq: 12 },
      state: { id: { $eq: stateId }, type: { $eq: WorkflowStateType.STARTED } },
      assignee: { id: { $eq: null } },
      project: { id: { $eq: projectId } },
      parent: { id: { $eq: parentId } },
      labelAssignments: { $some: { label: { id: labelId } } },
      createdBy: { id: { $eq: createdById } },
      priority: { $eq: 2 },
      estimate: { $eq: 5 },
    });

    const nullAssigneeOrLabel = buildIssueToolFilter({
      assigneeId,
      projectId: null,
      parentId: null,
      labelId: null,
      estimate: null,
    });
    expect(nullAssigneeOrLabel).toEqual({
      assignee: { id: { $eq: assigneeId } },
      project: { id: { $eq: null } },
      parent: { id: { $eq: null } },
      labelAssignments: { $none: {} },
      estimate: { $eq: null },
    });
  });
});
