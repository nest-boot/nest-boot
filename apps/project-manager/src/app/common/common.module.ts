import { AuthModule } from '@nest-boot/auth';
import { DatabaseModule } from '@nest-boot/database';
import { QueueModule } from '@nest-boot/queue';
import { Module } from '@nestjs/common';

import { BulkQueue } from './queues/bulk.queue.js';
import { BulkService } from './services/bulk.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, QueueModule],
  providers: [BulkQueue, BulkService],
  exports: [BulkQueue, BulkService],
})
export class CommonModule {}
