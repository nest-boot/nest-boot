import { mixinUser, mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { describeViewResource } from "./describe-view-resource.util.js";

it("rejects an entity without resource ownership", () => {
  class Unscoped extends BaseEntity {}
  const unscoped = new ConnectionBuilder(Unscoped).build();
  expect(() => describeViewResource(unscoped.Connection)).toThrow(
    /must be owned by User or Workspace/,
  );
});

it("uses entity ownership and the public connection name", () => {
  class Asset extends mixinWorkspace(BaseEntity) {}
  const { Connection } = new ConnectionBuilder(Asset).build();
  @ObjectType("WorkspaceAssetConnection", { description: "Workspace assets." })
  class RenamedAssetPage extends Connection {}
  expect(describeViewResource(RenamedAssetPage)).toMatchObject({
    publicName: "WorkspaceAssetConnection",
    key: "WORKSPACE_ASSET",
    scope: "workspace",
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
