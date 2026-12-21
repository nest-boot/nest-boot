import { ref } from "@mikro-orm/core";
import { GraphQLEnumType } from "graphql";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { WorkspaceMemberService } from "../../workspace/services/workspace-member.service.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { WorkspaceApiKeyRelationResolver } from "./workspace-api-key-relation.resolver.js";

describe("WorkspaceApiKeyRelationResolver", () => {
  beforeEach(() => {
    mockAuthorization();
  });

  it("filters supported permissions and resolves member and audit member relations", async () => {
    const owner = persistedEntity(new WorkspaceMember());
    const creator = persistedEntity(new WorkspaceMember());
    const modifier = persistedEntity(new WorkspaceMember());
    const revoker = persistedEntity(new WorkspaceMember());
    const members = new Map(
      [owner, creator, modifier, revoker].map((m) => [m.id, m]),
    );
    const getWorkspaceMember = vi.fn((id: string) =>
      Promise.resolve(members.get(id) ?? null),
    );
    const resolver = new WorkspaceApiKeyRelationResolver({
      getWorkspaceMember,
    } as unknown as WorkspaceMemberService);

    const entity = Object.assign(persistedEntity(new WorkspaceApiKey()), {
      member: ref(WorkspaceMember, owner),
      permissions: ["workspace:read", "retired:grant"],
      createdByWorkspaceMember: ref(WorkspaceMember, creator),
      lastModifiedByWorkspaceMember: ref(WorkspaceMember, modifier),
      revokedByWorkspaceMember: ref(WorkspaceMember, revoker),
    });

    const returnType = new GraphQLEnumType({
      name: "WorkspaceApiKeyPermission",
      values: { READ: { value: "workspace:read" } },
    });
    expect(resolver.permissions(entity, { returnType })).toEqual([
      "workspace:read",
    ]);
    await expect(resolver.member(entity)).resolves.toBe(owner);
    await expect(resolver.createdBy(entity)).resolves.toBe(creator);
    await expect(resolver.lastModifiedBy(entity)).resolves.toBe(modifier);
    await expect(resolver.revokedBy(entity)).resolves.toBe(revoker);
    expect(getWorkspaceMember).toHaveBeenCalledTimes(4);
  });
});
