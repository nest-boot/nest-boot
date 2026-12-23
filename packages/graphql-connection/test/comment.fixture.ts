import { Collection, EntitySchema, type Ref } from "@mikro-orm/core";
import { FullTextType } from "@mikro-orm/sql";
import { BaseEntity, onFullTextCreate } from "@nest-boot/database";
import {
  Args,
  HideField,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
} from "../src/index.js";

@ObjectType()
export class Comment extends BaseEntity {
  @HideField()
  parent!: Ref<Comment> | null;

  @HideField()
  original!: Ref<Comment> | null;

  @HideField()
  responses = new Collection<Comment>(this);

  @HideField()
  body!: string;

  @HideField()
  visible!: boolean;

  @HideField()
  searchableBody!: string | null;
}

export const schema = new EntitySchema({
  class: Comment,
  extends: BaseEntity,
  properties: {
    parent: { kind: "m:1", entity: () => Comment, ref: true, nullable: true },
    responses: { kind: "1:m", entity: () => Comment, mappedBy: "parent" },
    original: { kind: "m:1", entity: () => Comment, ref: true, nullable: true },
    body: { type: "string" },
    visible: { type: "boolean" },
    searchableBody: {
      type: FullTextType,
      nullable: true,
      onCreate: onFullTextCreate("body"),
    },
  },
});

export const { Connection, ConnectionArgs } = new ConnectionBuilder(Comment)
  .addField({
    field: "body",
    type: "string",
    searchable: true,
    filterable: true,
    fulltext: "searchableBody",
  })
  .addField({
    field: "original_body",
    replacement: "original.body",
    type: "string",
    sortable: true,
  })
  .addField({ field: "visible", type: "boolean", filterable: true })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "date",
    sortable: true,
  })
  .build();

@Resolver(() => Comment)
export class CommentResolver {
  @Query(() => Connection)
  comments(
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<Comment>,
  ) {
    return Connection.find(args, { where: { parent: null } });
  }

  @ResolveField(() => Connection)
  children(
    @Parent() parent: Comment,
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<Comment>,
  ) {
    return Connection.findByParent(parent, "parent", args);
  }
}
