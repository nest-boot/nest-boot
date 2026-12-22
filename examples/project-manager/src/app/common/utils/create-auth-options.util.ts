import type { AuthModuleOptions } from '@nest-boot/auth';
import type { ConfigService } from '@nest-boot/config';
import { WorkspaceFile } from '@nest-boot/file';
import { Mailer } from '@nest-boot/mailer';
import { RequestContext } from '@nest-boot/request-context';

import { AgentSkill } from '@/app/agent-skill/entities/agent-skill.entity.js';
import { Comment } from '@/app/comment/entities/comment.entity.js';
import { Cycle } from '@/app/issue/entities/cycle.entity.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueHistory } from '@/app/issue/entities/issue-history.entity.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectHistory } from '@/app/project/entities/project-history.entity.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';
import { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';

import {
  type projectManagementPermissions,
  readableResources,
  writableResources,
} from '../constants/auth.constants.js';

const subjects = {
  issue: Issue,
  cycle: Cycle,
  'issue-history': IssueHistory,
  'issue-label': IssueLabel,
  'issue-status': IssueStatus,
  project: Project,
  'project-history': ProjectHistory,
  'project-label': ProjectLabel,
  'project-status': ProjectStatus,
  comment: Comment,
  'agent-skill': AgentSkill,
  'workspace-file': WorkspaceFile,
} as const;

/**
 * Builds authentication options and workspace authorization policy.
 * @param configService - Application configuration.
 * @returns Authentication options.
 */
export function createAuthOptions(
  configService: ConfigService,
): AuthModuleOptions<string, (typeof projectManagementPermissions)[number]> {
  const appUrl = configService.get('APP_URL', 'http://localhost:3000');
  return {
    buildAbility: ({ builder, workspace, workspacePermissions }) => {
      if (!workspace) {
        return;
      }
      // Platform metadata access must never grant tenant business privileges.
      if (workspacePermissions.includes('workspace:update')) {
        for (const resource of [
          'issue-status',
          'project-status',
          'cycle',
        ] as const) {
          if (workspacePermissions.includes(`${resource}:read`)) {
            builder.can('write', subjects[resource]);
          }
        }
        for (const resource of ['comment', 'agent-skill'] as const) {
          if (workspacePermissions.includes(`${resource}:write`)) {
            builder.can('manage', subjects[resource]);
          }
        }
      }
      if (workspacePermissions.includes('issue:manage')) {
        builder.can('manage', Issue);
      }
      if (workspacePermissions.includes('project:manage')) {
        builder.can('manage', Project);
        builder.can('read', [ProjectLabel, ProjectStatus]);
      }
      for (const resource of readableResources) {
        if (workspacePermissions.includes(`${resource}:read`)) {
          builder.can('read', subjects[resource]);
        }
      }
      for (const resource of writableResources) {
        if (workspacePermissions.includes(`${resource}:write`)) {
          builder.can(
            ['read', 'create', 'update', 'delete'],
            subjects[resource],
          );
        }
      }
    },

    trustedOrigins: [appUrl],
    user: {
      changeEmail: {
        enabled: true,
      },
      deleteUser: {
        enabled: true,
      },
    },
    workspace: {
      sendWorkspaceInvitationEmail: async ({
        email,
        id,
        inviter,
        workspace,
      }) => {
        const url = new URL('/invite', appUrl);
        url.searchParams.set('invitationId', id);

        const mailer = RequestContext.get(Mailer);
        if (!mailer) {
          throw new Error('Mailer is unavailable');
        }

        await mailer.sendMail({
          to: email,
          subject: `Invitation to join ${workspace.name}`,
          text: `${inviter.name} invited you to join ${workspace.name}: ${url.toString()}`,
        });
      },
    },
  };
}
