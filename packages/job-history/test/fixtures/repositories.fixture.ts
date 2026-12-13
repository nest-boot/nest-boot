import { User } from "@nest-boot/auth";
import { UserRepository } from "@nest-boot/auth";
import { Workspace } from "@nest-boot/auth";
import { WorkspaceMember } from "@nest-boot/auth";
import { WorkspaceRepository } from "@nest-boot/auth";
import { WorkspaceMemberRepository } from "@nest-boot/auth";

import { Job } from "../../src/entities/job.entity.js";
import { JobRepository } from "../../src/repositories/job.repository.js";

type SqlManager = ConstructorParameters<typeof JobRepository>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  const em = manager as SqlManager;
  return {
    get job() {
      return new JobRepository(em, Job);
    },
    get user() {
      return new UserRepository(em, User);
    },
    get workspace() {
      return new WorkspaceRepository(em, Workspace);
    },
    get workspaceMember() {
      return new WorkspaceMemberRepository(em, WorkspaceMember);
    },
  };
}
