import { can, PreAuthorize, WorkspaceMember } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';

import { Project } from '@/app/project/entities/project.entity.js';

import type { IssueSuggestionReasonReference } from '../dtos/issue-suggestion-reason-reference.object.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueSuggestionReferenceType } from '../enums/issue-suggestion-reference-type.enum.js';
import { IssueSuggestionRepository } from '../repositories/issue-suggestion.repository.js';
import type { SuggestionReason } from '../schemas/issue-suggestion.schema.js';

@Injectable()
export class IssueSuggestionReasonService {
  constructor(
    private readonly issueSuggestionRepository: IssueSuggestionRepository,
  ) {}

  @PreAuthorize('read', Issue)
  async resolveReasons(workspace: string, reasons: SuggestionReason[]) {
    const resolved = await Promise.all(
      reasons.map(async (reason) => {
        const references = await Promise.all(
          reason.references.map((reference) =>
            this.reference(workspace, reference),
          ),
        );
        const visible = references.filter((item) => item !== null);
        return visible.length === references.length
          ? { text: reason.text, references: visible }
          : null;
      }),
    );
    return resolved.filter((reason) => reason !== null);
  }

  private async reference(
    workspace: string,
    { type, id }: SuggestionReason['references'][number],
  ): Promise<IssueSuggestionReasonReference | null> {
    switch (type) {
      case IssueSuggestionReferenceType.ISSUE: {
        const issue = await this.issueSuggestionRepository.issue(id);
        if (
          issue?.workspace.id === workspace &&
          !issue.trashedAt &&
          can('read', issue)
        ) {
          return { type, id, label: `#${issue.number}`, title: issue.title };
        }
        break;
      }
      case IssueSuggestionReferenceType.PROJECT: {
        if (!can('read', Project)) {
          return null;
        }
        const project = await this.issueSuggestionRepository.project(id);
        if (
          project?.workspace.id === workspace &&
          !project.trashedAt &&
          can('read', project)
        ) {
          return { type, id, label: project.name, title: null };
        }
        break;
      }
      case IssueSuggestionReferenceType.WORKSPACE_MEMBER: {
        if (!can('read', WorkspaceMember)) {
          return null;
        }
        const member = await this.issueSuggestionRepository.member(id);
        if (member?.workspaceId === workspace && can('read', member)) {
          return { type, id, label: member.name, title: null };
        }
        break;
      }
    }
    return null;
  }
}
