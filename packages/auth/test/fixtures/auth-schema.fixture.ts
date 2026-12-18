import {
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from "@nest-boot/graphql";
import {
  countPrecisionEnum,
  orderDirectionEnum,
} from "@nest-boot/graphql-connection";
import type { Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { createAuthEnums } from "../../src/core/utils/create-auth-enums.util.js";
import { withAuthTestFeatures } from "./enabled-auth-features.fixture.js";

/**
 * Builds a standalone schema with the same catalogs as an Auth application.
 * @param resolvers - Resolvers serving this schema.
 * @param options - Application-specific permission catalogs.
 * @returns Compiled schema.
 */
export async function buildAuthSchema(
  resolvers: Type[],
  options: AuthModuleOptions = {},
) {
  const { features } = withAuthTestFeatures({
    ...options,
    features: { workspace: { enabled: true }, ...options.features },
  });
  const enums = createAuthEnums(features ?? {});
  const moduleRef = await Test.createTestingModule({
    imports: [
      GraphQLSchemaBuilderModule,
      GraphQLModule.forFeature({
        enums: [...enums, countPrecisionEnum, orderDirectionEnum],
      }),
    ],
  }).compile();
  try {
    return await moduleRef.get(GraphQLSchemaFactory).create(resolvers);
  } finally {
    await moduleRef.close();
  }
}
