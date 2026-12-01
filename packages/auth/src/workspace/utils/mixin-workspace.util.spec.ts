import { EntitySchema, type PolicyCallback } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";
import { mixinWorkspace } from "./mixin-workspace.util.js";

describe("mixinWorkspace", () => {
  it("reuses the default standalone mixin with workspace relation and app.auth.workspace.id policy", () => {
    const first = mixinWorkspace();
    const second = mixinWorkspace();

    expect(first).toBe(second);

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.properties.workspace).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      index: true,
      defaultRaw:
        "(NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.workspace.entity?.()).toBe(Workspace);

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ workspace: "workspace_id" }, {} as never)).toBe(
      `"workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    );
  });

  it("caches the default mixin per base class", () => {
    const first = mixinWorkspace(BaseEntity);
    const second = mixinWorkspace(BaseEntity);

    expect(first).toBe(second);
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);
  });

  it("supports custom decorators, property overrides, and policy overrides", () => {
    const decorator = vi.fn();
    const Mixed = mixinWorkspace(BaseEntity, {
      property: {
        deleteRule: "restrict",
        fieldName: "ws_id",
      },
      decorators: [decorator],
      policy: {
        type: "restrictive",
        roles: ["authenticated", "anonymous"],
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.workspace).toMatchObject({
      deleteRule: "restrict",
      fieldName: "ws_id",
    });
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "workspace");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "restrictive",
      roles: ["authenticated", "anonymous"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ workspace: "workspace_id" }, {} as never)).toBe(
      `"workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    );
  });

  it("allows disabling the RLS policy", () => {
    const Mixed = mixinWorkspace({ policy: false });
    expect(EntitySchema.REGISTRY.get(Mixed)?.meta.policies).toEqual([]);
  });
});
