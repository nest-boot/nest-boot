import {
  type INestApplication,
  type INestApplicationContext,
} from "@nestjs/common";
import {
  ExpressAdapter,
  type NestExpressApplication,
} from "@nestjs/platform-express";
import { expectTypeOf } from "vitest";

import { NestFactory } from "./nest.factory.js";

it("infers application types from adapters and accepts explicit generics", () => {
  expectTypeOf(NestFactory.create({}, new ExpressAdapter())).toEqualTypeOf<
    Promise<NestExpressApplication>
  >();
  expectTypeOf(NestFactory.create<NestExpressApplication>({})).toEqualTypeOf<
    Promise<NestExpressApplication>
  >();
  expectTypeOf(NestFactory.create({})).toEqualTypeOf<
    Promise<INestApplication>
  >();
  expectTypeOf(NestFactory.createApplicationContext({})).toEqualTypeOf<
    Promise<INestApplicationContext>
  >();
});
