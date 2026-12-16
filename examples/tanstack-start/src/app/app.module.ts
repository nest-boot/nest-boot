import { TanStackStartModule } from "@nest-boot/tanstack-start";
import { Module } from "@nestjs/common";

import { TraceModule } from "@/app/trace/trace.module.js";

@Module({
  imports: [
    TraceModule,
    TanStackStartModule.forRoot({ dev: process.argv.includes("--dev") }),
  ],
})
export class AppModule {}
