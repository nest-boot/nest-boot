import { Module } from "@nestjs/common";

import { GreetingModule } from "./greeting.module.js";

@Module({ imports: [GreetingModule] })
export class AppModule {}
