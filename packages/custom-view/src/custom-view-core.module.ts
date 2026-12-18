import { AuthModule } from "@nest-boot/auth";
import { DynamicEnumModule } from "@nest-boot/graphql";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
@Module({
  imports: [DiscoveryModule, DynamicEnumModule, AuthModule, ValidatorModule],
  providers: [CustomViewRegistryService],
  exports: [CustomViewRegistryService],
})
export class CustomViewCoreModule {}
