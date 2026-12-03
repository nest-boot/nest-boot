import { ConfigModule } from "@nest-boot/config";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { QueueStartCommand } from "./commands/queue-start.command.js";
import { QueueHealthIndicator } from "./queue.health-indicator.js";
import { QueueManager } from "./queue.manager.js";

/** Redis queues, event readers and explicitly started Workers. */
@Module({
  imports: [ConfigModule, DiscoveryModule, RequestContextModule],
  providers: [QueueManager, QueueHealthIndicator, QueueStartCommand],
  exports: [QueueManager, QueueHealthIndicator],
})
export class QueueModule {}
