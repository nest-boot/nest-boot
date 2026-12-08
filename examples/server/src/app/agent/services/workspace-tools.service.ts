import type { AnyMastraTool } from '@nest-boot/mastra';
import { Injectable, type Type } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';

import { ArchiveIssueTool } from '../tools/archive-issue.tool.js';
import { ArchiveProjectTool } from '../tools/archive-project.tool.js';
import { CountIssuesTool } from '../tools/count-issues.tool.js';
import { CountProjectsTool } from '../tools/count-projects.tool.js';
import { CreateCommentTool } from '../tools/create-comment.tool.js';
import { CreateFileTool } from '../tools/create-file.tool.js';
import { CreateIssueTool } from '../tools/create-issue.tool.js';
import { CreateIssueRelationTool } from '../tools/create-issue-relation.tool.js';
import { CreateLabelTool } from '../tools/create-label.tool.js';
import { CreateProjectTool } from '../tools/create-project.tool.js';
import { CreateWorkflowStateTool } from '../tools/create-workflow-state.tool.js';
import { DeleteCommentTool } from '../tools/delete-comment.tool.js';
import { DeleteFileTool } from '../tools/delete-file.tool.js';
import { DeleteIssueTool } from '../tools/delete-issue.tool.js';
import { DeleteIssueRelationTool } from '../tools/delete-issue-relation.tool.js';
import { DeleteLabelTool } from '../tools/delete-label.tool.js';
import { DeleteProjectTool } from '../tools/delete-project.tool.js';
import { GetCommentTool } from '../tools/get-comment.tool.js';
import { GetFileTool } from '../tools/get-file.tool.js';
import { GetIssueTool } from '../tools/get-issue.tool.js';
import { GetLabelTool } from '../tools/get-label.tool.js';
import { GetProjectTool } from '../tools/get-project.tool.js';
import { ListCommentsTool } from '../tools/list-comments.tool.js';
import { ListFilesTool } from '../tools/list-files.tool.js';
import { ListIssueAssigneesTool } from '../tools/list-issue-assignees.tool.js';
import { ListIssueRelationsTool } from '../tools/list-issue-relations.tool.js';
import { ListIssuesTool } from '../tools/list-issues.tool.js';
import { ListLabelsTool } from '../tools/list-labels.tool.js';
import { ListProjectsTool } from '../tools/list-projects.tool.js';
import { ListWorkflowStatesTool } from '../tools/list-workflow-states.tool.js';
import { MoveIssueTool } from '../tools/move-issue.tool.js';
import { MoveSubIssueTool } from '../tools/move-sub-issue.tool.js';
import { MoveWorkflowStateTool } from '../tools/move-workflow-state.tool.js';
import { SetIssueLabelsTool } from '../tools/set-issue-labels.tool.js';
import { UnarchiveIssueTool } from '../tools/unarchive-issue.tool.js';
import { UnarchiveProjectTool } from '../tools/unarchive-project.tool.js';
import { UpdateCommentTool } from '../tools/update-comment.tool.js';
import { UpdateFileTool } from '../tools/update-file.tool.js';
import { UpdateIssueTool } from '../tools/update-issue.tool.js';
import { UpdateIssueRelationTool } from '../tools/update-issue-relation.tool.js';
import { UpdateLabelTool } from '../tools/update-label.tool.js';
import { UpdateProjectTool } from '../tools/update-project.tool.js';
import { UpdateWorkflowStateTool } from '../tools/update-workflow-state.tool.js';

@Injectable()
export class WorkspaceToolsService {
  static readonly registrations = {
    archiveIssue: ArchiveIssueTool,
    archiveProject: ArchiveProjectTool,
    countIssues: CountIssuesTool,
    countProjects: CountProjectsTool,
    createComment: CreateCommentTool,
    createFile: CreateFileTool,
    createIssue: CreateIssueTool,
    createIssueRelation: CreateIssueRelationTool,
    createLabel: CreateLabelTool,
    createProject: CreateProjectTool,
    createWorkflowState: CreateWorkflowStateTool,
    deleteComment: DeleteCommentTool,
    deleteFile: DeleteFileTool,
    deleteIssue: DeleteIssueTool,
    deleteIssueRelation: DeleteIssueRelationTool,
    deleteLabel: DeleteLabelTool,
    deleteProject: DeleteProjectTool,
    getComment: GetCommentTool,
    getFile: GetFileTool,
    getIssue: GetIssueTool,
    getLabel: GetLabelTool,
    getProject: GetProjectTool,
    listComments: ListCommentsTool,
    listFiles: ListFilesTool,
    listIssueAssignees: ListIssueAssigneesTool,
    listIssueRelations: ListIssueRelationsTool,
    listIssues: ListIssuesTool,
    listLabels: ListLabelsTool,
    listProjects: ListProjectsTool,
    listWorkflowStates: ListWorkflowStatesTool,
    moveIssue: MoveIssueTool,
    moveSubIssue: MoveSubIssueTool,
    moveWorkflowState: MoveWorkflowStateTool,
    setIssueLabels: SetIssueLabelsTool,
    unarchiveIssue: UnarchiveIssueTool,
    unarchiveProject: UnarchiveProjectTool,
    updateComment: UpdateCommentTool,
    updateFile: UpdateFileTool,
    updateIssue: UpdateIssueTool,
    updateIssueRelation: UpdateIssueRelationTool,
    updateLabel: UpdateLabelTool,
    updateProject: UpdateProjectTool,
    updateWorkflowState: UpdateWorkflowStateTool,
  } satisfies Record<string, Type<AnyMastraTool>>;

  constructor(private readonly moduleRef: ModuleRef) {}

  getTools(): Record<string, AnyMastraTool> {
    return Object.fromEntries(
      Object.entries(WorkspaceToolsService.registrations).map(
        ([name, tool]) => [name, this.moduleRef.get<AnyMastraTool>(tool)],
      ),
    );
  }
}
