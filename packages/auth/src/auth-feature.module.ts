import { Module } from "@nestjs/common";

/** Registers resource metadata without bootstrapping the authentication backend. */
@Module({})
export class AuthFeatureModule {}
