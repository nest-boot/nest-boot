import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceMember } from "@nest-boot/auth";
import { withPrimaryKeyType } from "@nest-boot/database";
import { Field, ID, ObjectType } from "@nest-boot/graphql";

import { CustomView } from "../interfaces/custom-view.interface.js";
import { BaseCustomView } from "./base-custom-view.entity.js";

const ownerPredicate = ({ owner }: Record<string, string>, type: string) =>
  `"${owner.replaceAll('"', '""')}" = nullif(current_setting('app.auth.workspace_member.id', true), '')::${type}`;
const owned = withPrimaryKeyType(() => WorkspaceMember, ownerPredicate);

@ObjectType({
  isAbstract: true,
  implements: () => [CustomView],
  description:
    "A member's private or shared list configuration within one workspace.",
})
@Entity({
  policies: [
    {
      name: "custom_view_visibility",
      type: "restrictive",
      roles: ["authenticated"],
      command: "select",
      using: withPrimaryKeyType(
        () => WorkspaceMember,
        (columns, type) =>
          `"${columns.shared.replaceAll('"', '""')}" or (${ownerPredicate(columns, type)})`,
      ),
    },
    {
      name: "custom_view_owner_on_update",
      type: "restrictive",
      command: "update",
      roles: ["authenticated"],
      using: owned,
      check: owned,
    },
    {
      name: "custom_view_owner_on_delete",
      type: "restrictive",
      command: "delete",
      roles: ["authenticated"],
      using: owned,
    },
    {
      name: "custom_view_owner_on_insert",
      type: "restrictive",
      command: "insert",
      roles: ["authenticated"],
      check: owned,
    },
  ],
})
@Index({ properties: ["workspace", "resourceType", "id"] })
export class WorkspaceCustomView extends mixinWorkspace(BaseCustomView) {
  @ManyToOne(() => WorkspaceMember, { ref: true, deleteRule: "cascade" })
  owner!: Ref<WorkspaceMember>;

  @Field(() => ID, {
    description:
      "Workspace member who owns this view, including after sharing.",
  })
  get ownerId(): Opt<string> {
    return this.owner.id;
  }

  @Field(() => Boolean, {
    description:
      "Whether other members with access to the resource can use this view.",
  })
  @Property({ type: t.boolean, default: false })
  shared: Opt<boolean> = false;
}
