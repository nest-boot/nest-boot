import { EntitySchema, type PolicyCallback } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { mixinWorkspaceMember } from "./mixin-workspace-member.util.js";

describe("mixinWorkspaceMember", () => {
  it("reuses the default standalone mixin with workspaceMember relation and app.auth.workspace_member.id policy", () => {
    const first = mixinWorkspaceMember();
    const second = mixinWorkspaceMember();

    expect(first).toBe(second);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.workspaceMember).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      index: true,
      defaultRaw:
        "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.workspaceMember.entity?.()).toBe(
      WorkspaceMember,
    );

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ workspaceMember: "workspace_member_id" }, {} as never)).toBe(
      `"workspace_member_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid`,
    );
  });

  it("caches the default mixin per base class", () => {
    const first = mixinWorkspaceMember(BaseEntity);
    const second = mixinWorkspaceMember(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);
  });

  it("supports custom decorators, property overrides, and policy overrides", () => {
    const decorator = vi.fn();
    const Mixed = mixinWorkspaceMember(BaseEntity, {
      property: {
        deleteRule: "restrict",
        fieldName: "member_id",
      },
      decorators: [decorator],
      policy: {
        type: "restrictive",
        command: "select",
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.workspaceMember).toMatchObject({
      deleteRule: "restrict",
      fieldName: "member_id",
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "workspaceMember");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "restrictive",
      command: "select",
    });
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinWorkspaceMember({ policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
  });
});
