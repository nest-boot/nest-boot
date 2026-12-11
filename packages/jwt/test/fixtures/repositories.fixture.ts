import { Jwk } from "../../src/entities/jwk.entity.js";
import { JwkRepository } from "../../src/repositories/jwk.repository.js";

type SqlManager = ConstructorParameters<typeof JwkRepository>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  const em = manager as SqlManager;
  return {
    get jwk() {
      return new JwkRepository(em, Jwk);
    },
  };
}
