import { Controller, Get } from "@nestjs/common";

import { TraceService } from "../services/trace.service.js";

@Controller("api/trace")
export class TraceController {
  constructor(private readonly traceService: TraceService) {}

  @Get()
  current() {
    return this.traceService.current();
  }
}
