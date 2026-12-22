import { Collection, type Opt, t } from "@mikro-orm/core";
import {
  Check,
  Entity,
  Index,
  OneToMany,
  Property,
} from "@mikro-orm/decorators/legacy";
import {
  BaseEntity,
  SearchableProperty,
  withPrimaryKeyType,
} from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import {
  DEFAULT_LANGUAGE,
  DEFAULT_TIMEZONE,
} from "../../common/schemas/regional-preferences.schema.js";
import { generateUrlIdentifier } from "../../common/utils/generate-url-identifier.util.js";
import { urlIdentifierCheckExpression } from "../../common/utils/url-identifier-check-expression.util.js";
// eslint-disable-next-line library-structure/no-runtime-cycle -- MikroORM resolves both sides of this bidirectional relation through deferred class callbacks.
import { WorkspaceMember } from "./workspace-member.entity.js";

/** Built-in Workspace entity with authentication persistence and access policies. */
@ObjectType({
  isAbstract: true,
  description:
    "An isolated multi-tenant workspace containing members, invitations, files, and domain resources.",
})
@Entity({
  policies: [
    {
      command: "select",
      using: () => "true",
      roles: ["authenticated", "anonymous"],
    },
    {
      command: "update",
      roles: ["authenticated"],
      using: withPrimaryKeyType(
        () => Workspace,
        ({ id }, type) =>
          `"${id}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
      ),
      check: withPrimaryKeyType(
        () => Workspace,
        ({ id }, type) =>
          `"${id}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
      ),
    },
    {
      command: "delete",
      roles: ["authenticated"],
      using: withPrimaryKeyType(
        () => Workspace,
        ({ id }, type) =>
          `"${id}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
      ),
    },
  ],
})
@Check<typeof Workspace>({
  property: "slug",
  expression: (columns) => urlIdentifierCheckExpression(columns.slug),
})
@Index({ properties: ["createdAt"] })
export class Workspace extends BaseEntity {
  /** Primary key (auto-generated). */
  @Field(() => ID, {
    description: "The workspace's unique identifier.",
  })
  declare id: Opt<string>;

  /** Workspace display name. */
  @Property({ type: t.string })
  @Field(() => String, {
    description: "Human-readable display name of the workspace.",
  })
  name!: string;

  /** Time zone for workspace-wide date and time rules. */
  @Property({ type: t.text, default: DEFAULT_TIMEZONE })
  @Field(() => String, {
    description: "The workspace's IANA time zone. Defaults to UTC.",
  })
  timezone: Opt<string> = DEFAULT_TIMEZONE;

  /** Default language for this workspace. */
  @Property({ type: t.text, default: DEFAULT_LANGUAGE })
  @Field(() => String, {
    description:
      "The workspace's default ISO 639-1 language code. Defaults to en.",
  })
  language: Opt<string> = DEFAULT_LANGUAGE;

  /** Unique workspace identifier for URL paths. */
  @Property({ type: t.text, unique: true, onCreate: generateUrlIdentifier })
  @Field(() => String, {
    description:
      "Unique URL-safe slug identifying the workspace in URLs and headers.",
  })
  slug!: Opt<string>;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Timestamp when the workspace was created. */
  @Field(() => Date, {
    description: "When the workspace was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date, {
    description: "When the workspace record was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /** WorkspaceMembers of this workspace; reads retain the caller's RLS scope. */
  @OneToMany(() => WorkspaceMember, "workspace")
  @HideField()
  members: Collection<WorkspaceMember> = new Collection<WorkspaceMember>(this);
}
