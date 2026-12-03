import { FileModule } from '@nest-boot/file';
import { Module } from '@nestjs/common';

import { FileMarkdownService } from './services/file-markdown.service.js';

@Module({
  imports: [FileModule],
  providers: [FileMarkdownService],
  exports: [FileMarkdownService],
})
export class CommonModule {}
