import type { EntityManager } from '@mikro-orm/core';
import type { CustomFieldService } from '@nest-boot/custom-field';
import { replaceFileReferences } from '@nest-boot/file';
import { ConflictException } from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import type { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import type { ProjectService } from '@/app/project/services/project.service.js';
import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';
import type { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import type { UpdateIssueInput } from '../dtos/update-issue.input.js';
import type { Issue } from '../entities/issue.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import type { IssueRepository } from '../repositories/issue.repository.js';
import type { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { findIssueAssignee } from './find-issue-assignee.util.js';
import { generateNextSubIssuePosition } from './generate-next-sub-issue-position.util.js';
import { resolveIssueLifecycleTimestamps } from './resolve-issue-lifecycle-timestamps.util.js';
import { resolveParentIssue } from './resolve-parent-issue.util.js';

interface UpdateIssueCollaborators {
  em: EntityManager;
  issueRepository: IssueRepository;
  issueRelationRepository: IssueRelationRepository;
  customFieldService: CustomFieldService;
  fileMarkdownService: FileMarkdownService;
  projectService: ProjectService;
  workflowStateService: WorkflowStateService;
}

/**
 * Applies validated field, hierarchy, lifecycle, custom-field, and file-reference updates to a locked issue.
 * @param collaborators - Repositories and domain services participating in the update transaction.
 * @param workspaceId - Current workspace ID.
 * @param issue - Locked issue entity to update.
 * @param input - Partial update payload.
 * @returns The updated issue entity.
 */
export async function updateIssueRecord(
  collaborators: UpdateIssueCollaborators,
  workspaceId: string,
  issue: Issue,
  input: UpdateIssueInput,
): Promise<Issue> {
  const {
    em,
    issueRepository,
    issueRelationRepository,
    customFieldService,
    fileMarkdownService,
    projectService,
    workflowStateService,
  } = collaborators;

  if (issue.archivedAt || issue.trashedAt) {
    throw new ConflictException('Restore this issue before editing it');
  }
  const {
    stateId,
    projectId,
    parentId,
    assigneeId,
    description,
    customFields,
    ...fields
  } = input;
  const nextState =
    stateId === undefined
      ? issue.state.getEntity()
      : await workflowStateService.requireInWorkspace(workspaceId, stateId);
  const project =
    projectId === undefined || projectId === (issue.project?.id ?? null)
      ? issue.project
      : await projectService.requireAssignable(workspaceId, projectId);
  const parentChanged =
    parentId !== undefined && parentId !== (issue.parent?.id ?? null);
  const resolvedParent = parentChanged
    ? await resolveParentIssue(
        em,
        issueRepository,
        workspaceId,
        parentId,
        issue.id,
      )
    : undefined;
  const subIssuePosition = parentChanged
    ? resolvedParent
      ? await generateNextSubIssuePosition(
          issueRepository,
          workspaceId,
          resolvedParent.id,
        )
      : null
    : issue.subIssuePosition;
  const assignee =
    assigneeId === undefined || assigneeId === (issue.assignee?.id ?? null)
      ? issue.assignee
      : await findIssueAssignee(em, workspaceId, assigneeId);
  if (customFields?.length) {
    await customFieldService.applyValueChanges(
      em,
      issue,
      'update',
      customFields,
    );
  }
  const content =
    description == null
      ? {
          markdown: description,
          fileIds: description === null ? [] : undefined,
        }
      : await fileMarkdownService.persist(description);
  const now = new Date();
  const lifecycle = resolveIssueLifecycleTimestamps(nextState.type, issue, now);
  issueRepository.assign(
    issue,
    {
      ...fields,
      ...lifecycle,
      description: content.markdown,
      state: nextState,
      project,
      parent: parentChanged ? resolvedParent : issue.parent,
      subIssuePosition,
      assignee,
      lastModifiedAt: now,
      lastModifiedBy: getAuditActor(),
    },
    { ignoreUndefined: true },
  );
  if (
    stateId !== undefined &&
    nextState.type !== WorkflowStateType.DUPLICATE &&
    nextState.type !== WorkflowStateType.CANCELED
  ) {
    await issueRelationRepository.nativeDelete({
      workspace: workspaceId,
      issue: { id: issue.id, workspace: workspaceId },
      type: IssueRelationType.DUPLICATE,
    });
  }
  if (content.fileIds !== undefined) {
    await replaceFileReferences(em, issue, content.fileIds);
  }
  return issue;
}
