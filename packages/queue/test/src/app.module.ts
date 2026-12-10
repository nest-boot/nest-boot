import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { WorkerModule } from "./app/worker/worker.module.js";

@Module({
  imports: [QueueModule, WorkerModule],
})
export class AppModule {}
