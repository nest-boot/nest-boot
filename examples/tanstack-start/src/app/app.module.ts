import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

import { TraceModule } from "@/app/trace/trace.module.js";

@Module({ imports: [RequestContextModule, TraceModule] })
export class AppModule {}
