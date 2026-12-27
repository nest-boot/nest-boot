import { ConfigModule } from '@nest-boot/config';
import { Module } from '@nestjs/common';

import { IssueModule } from '@/app/issue/issue.module.js';
import { IssueCommentModule } from '@/app/issue-comment/issue-comment.module.js';
import { IssueStatusModule } from '@/app/issue-status/issue-status.module.js';
import { ProjectModule } from '@/app/project/project.module.js';

import { TriageAgent } from './agents/triage.agent.js';
import { TriageSuggestionsResolver } from './resolvers/triage-suggestions.resolver.js';
import { ReviewTriageTool } from './tools/review-triage.tool.js';
import { TriageIssueTool } from './tools/triage-issue.tool.js';

@Module({
  imports: [
    ConfigModule,
    IssueModule,
    IssueCommentModule,
    IssueStatusModule,
    ProjectModule,
  ],
  providers: [
    TriageSuggestionsResolver,
    TriageAgent,
    ReviewTriageTool,
    TriageIssueTool,
  ],
  exports: [ReviewTriageTool, TriageIssueTool],
})
export class TriageModule {}
