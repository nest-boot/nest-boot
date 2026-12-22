import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { HistorySubscriber } from "./subscribers/history.subscriber.js";

@Module({
  imports: [DatabaseModule],
  providers: [HistorySubscriber],
  exports: [HistorySubscriber],
})
export class HistoryCoreModule {}
