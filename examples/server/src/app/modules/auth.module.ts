import { AuthModule } from '@nest-boot/auth';
import { ConfigModule, ConfigService } from '@nest-boot/config';
import { UserFile, WorkspaceFile } from '@nest-boot/file';
import { Mailer } from '@nest-boot/mailer';
import { RequestContext } from '@nest-boot/request-context';

import { AgentSkill } from '@/app/agent-skill/entities/agent-skill.entity.js';
import { Comment } from '@/app/comment/entities/comment.entity.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';
import { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';

const memberPermissions = [
  'project-management:read',
  'project-management:write',
] as const;

const projectManagementPermissions = [
  ...memberPermissions,
  'issue:manage',
  'project:manage',
] as const;

export const AuthDynamicModule = AuthModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    const appUrl = configService.get<string>(
      'APP_URL',
      'http://localhost:3000',
    );
    return {
      buildAbility: ({ builder, user, workspace, permissions }) => {
        if (user) {
          builder.can(['read', 'create', 'update', 'delete'], UserFile);
        }
        if (!workspace) {
          return;
        }
        if (permissions.includes('issue:manage')) {
          builder.can('manage', Issue);
        }
        if (permissions.includes('project:manage')) {
          builder.can('manage', Project);
          builder.can('read', [ProjectLabel, ProjectStatus]);
        }
        if (permissions.includes('project-management:read')) {
          builder.can('read', [
            Issue,
            Project,
            AgentSkill,
            IssueStatus,
            ProjectStatus,
            ProjectLabel,
            IssueLabel,
            Comment,
            WorkspaceFile,
          ]);
        }
        if (permissions.includes('project-management:write')) {
          builder.can('create', [
            Issue,
            Project,
            AgentSkill,
            IssueLabel,
            ProjectLabel,
            Comment,
            WorkspaceFile,
          ]);
          builder.can('update', [
            Issue,
            Project,
            AgentSkill,
            IssueLabel,
            ProjectLabel,
            Comment,
            WorkspaceFile,
          ]);
          builder.can('delete', [
            Issue,
            Project,
            AgentSkill,
            IssueLabel,
            ProjectLabel,
            Comment,
            WorkspaceFile,
          ]);
        }
      },

      admin: { enabled: true },
      apiKey: {
        enabled: true,
        system: { enabled: true },
        user: { enabled: true },
        workspace: { enabled: true },
      },
      trustedOrigins: [appUrl],
      user: {
        roles: {
          user: ['user-api-key:read', 'user-api-key:write'] as const,
        },
        changeEmail: {
          enabled: true,
        },
        deleteUser: {
          enabled: true,
        },
      },
      workspace: {
        enabled: true,
        permissions: projectManagementPermissions,
        roles: {
          owner: projectManagementPermissions,
          admin: projectManagementPermissions,
          member: memberPermissions,
        },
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
  },
});
