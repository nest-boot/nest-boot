import { ConfigModule } from '@nest-boot/config';
import { FileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [ConfigModule, FileModule],
  providers: [FileMarkdownService],
  exports: [FileMarkdownService],
})
export class FileMarkdownModule {}
