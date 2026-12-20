import { Module } from "@nestjs/common";

import { GreetingController } from "@/app/greeting/controllers/greeting.controller.js";

@Module({ controllers: [GreetingController] })
export class AppModule {}
