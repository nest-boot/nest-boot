import { DatabaseModule } from '@nest-boot/database';
import { FileModule } from '@nest-boot/file';
import { GraphQLConnectionModule } from '@nest-boot/graphql-connection';
import { Module } from '@nestjs/common';

import { IssueModule } from '@/app/issue/issue.module.js';
import { ProjectModule } from '@/app/project/project.module.js';

import { IssueAttachment } from './entities/issue-attachment.entity.js';
import { ProjectAttachment } from './entities/project-attachment.entity.js';
import { IssueAttachmentRepository } from './repositories/issue-attachment.repository.js';
import { ProjectAttachmentRepository } from './repositories/project-attachment.repository.js';
import { IssueAttachmentResolver } from './resolvers/issue-attachment.resolver.js';
import { IssueAttachmentsResolver } from './resolvers/issue-attachments.resolver.js';
import { ProjectAttachmentResolver } from './resolvers/project-attachment.resolver.js';
import { ProjectAttachmentsResolver } from './resolvers/project-attachments.resolver.js';
import { AttachmentService } from './services/attachment.service.js';

@Module({
  imports: [
    DatabaseModule,
    FileModule.forFeature([IssueAttachment, ProjectAttachment]),
    GraphQLConnectionModule,
    IssueModule,
    ProjectModule,
  ],
  providers: [
    IssueAttachmentRepository,
    ProjectAttachmentRepository,
    AttachmentService,
    IssueAttachmentResolver,
    IssueAttachmentsResolver,
    ProjectAttachmentResolver,
    ProjectAttachmentsResolver,
  ],
})
export class AttachmentModule {}
