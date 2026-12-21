import { File } from "../../src/entities/file.entity.js";
import { FileRepository } from "../../src/repositories/file.repository.js";

type SqlManager = ConstructorParameters<typeof FileRepository>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  const em = manager as SqlManager;
  return {
    get file() {
      return new FileRepository(em, File);
    },
  };
}
