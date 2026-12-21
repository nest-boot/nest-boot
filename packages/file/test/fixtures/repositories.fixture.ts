import { File } from "../../src/entities/file.entity.js";
import { UserFile } from "../../src/entities/user-file.entity.js";
import { WorkspaceFile } from "../../src/entities/workspace-file.entity.js";
import { FileRepository } from "../../src/repositories/file.repository.js";
import { UserFileRepository } from "../../src/repositories/user-file.repository.js";
import { WorkspaceFileRepository } from "../../src/repositories/workspace-file.repository.js";

type SqlManager = ConstructorParameters<typeof FileRepository>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  const em = manager as SqlManager;
  return {
    get userFile() {
      return new UserFileRepository(em, UserFile);
    },
    get workspaceFile() {
      return new WorkspaceFileRepository(em, WorkspaceFile);
    },
    get file() {
      return new FileRepository(em, File);
    },
  };
}
