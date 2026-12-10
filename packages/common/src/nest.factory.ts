import { NestFactory as baseFactory } from "@nestjs/core";

import { guardBootstrap } from "./utils/guard-bootstrap.util.js";

/** Starts one Nest application per process and returns Nest's original application instance. */
export const NestFactory: Pick<typeof baseFactory, keyof typeof baseFactory> = {
  create: guardBootstrap(baseFactory.create.bind(baseFactory)),
  createApplicationContext: guardBootstrap(
    baseFactory.createApplicationContext.bind(baseFactory),
  ),
  createMicroservice: guardBootstrap(
    baseFactory.createMicroservice.bind(baseFactory),
  ),
};
