import { BaseEntity } from "../entities/base.entity.js";
import { getTenantScopes } from "./get-tenant-scopes.util.js";
import { mixinTenant } from "./mixin-tenant.util.js";

describe("getTenantScopes", () => {
  it("preserves inherited scopes without eagerly resolving deferred entity classes", () => {
    class Owner extends BaseEntity {}
    const resolve = vi.fn(() => Owner);
    const WorkspaceOwned = mixinTenant(BaseEntity, {
      property: { entity: resolve, name: "workspace" },
      policy: { variable: "app.workspace.id" },
    });
    class Document extends mixinTenant(WorkspaceOwned, {
      property: { entity: resolve, name: "additionalOwner", nullable: true },
      policy: false,
    }) {}
    expect(getTenantScopes(BaseEntity)).toEqual([]);
    expect(getTenantScopes(Document)).toEqual([
      {
        property: "workspace",
        fieldName: "workspace_id",
        entity: resolve,
        variable: "app.workspace.id",
        nullable: false,
      },
      {
        property: "additionalOwner",
        fieldName: "additional_owner_id",
        entity: resolve,
        variable: undefined,
        nullable: true,
      },
    ]);
    expect(resolve).not.toHaveBeenCalled();
  });
});
