import { mixinUser, mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { describeViewResource } from "./describe-view-resource.util.js";

it("rejects missing or ambiguous entity ownership", () => {
  class Unscoped extends BaseEntity {}
  class Dual extends mixinUser(mixinWorkspace(BaseEntity)) {}
  const unscoped = new ConnectionBuilder(Unscoped).build();
  const dual = new ConnectionBuilder(Dual).build();
  expect(() => describeViewResource(unscoped.Connection)).toThrow(
    /must be owned by User or Workspace/,
  );
  expect(() => describeViewResource(dual.Connection)).toThrow(/Ambiguous/);
});

it("uses entity ownership and the public connection name", () => {
  class Asset extends mixinWorkspace(BaseEntity) {}
  const { Connection } = new ConnectionBuilder(Asset).build();
  @ObjectType("WorkspaceAssetConnection", { description: "Workspace assets." })
  class RenamedAssetPage extends Connection {}
  expect(describeViewResource(RenamedAssetPage)).toMatchObject({
    key: "WORKSPACE_ASSET",
    scope: "workspace",
    subject: Asset,
  });
});

it("requires a public object type whose name yields a valid resource key", () => {
  class Asset extends mixinUser(BaseEntity) {}
  const { Connection } = new ConnectionBuilder(Asset).build();
  class MissingType extends Connection {}
  @ObjectType("_AssetsConnection", { description: "An invalid resource key." })
  class InvalidKey extends Connection {}

  expect(() => describeViewResource(MissingType)).toThrow(
    /GraphQL object type/,
  );
  expect(() => describeViewResource(InvalidKey)).toThrow(
    /Invalid custom view resource name/,
  );
});
