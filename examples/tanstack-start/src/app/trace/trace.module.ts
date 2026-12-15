import { Module } from "@nestjs/common";

import { TraceController } from "./controllers/trace.controller.js";
import { TraceService } from "./services/trace.service.js";
import { TRACE_SERVICE } from "./trace.constants.js";

@Module({
  controllers: [TraceController],
  providers: [
    TraceService,
    { provide: TRACE_SERVICE, useExisting: TraceService },
  ],
})
export class TraceModule {}
