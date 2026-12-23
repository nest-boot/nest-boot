import type { Collection, Ref } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import { ConnectionBuilder, OrderDirection } from "../index.js";
import type { ConnectionFindOptions } from "../interfaces/connection-find-options.interface.js";
import type { ConnectionCountOptions } from "../types/connection-count-options.type.js";
import type { GeneratedConnection } from "../types/generated-connection.type.js";

class Issue extends BaseEntity {
  title!: string;
  comments!: Collection<Comment>;
  related!: Collection<Issue>;
}

class Comment extends BaseEntity {
  body!: string;
  children!: Collection<Comment>;
  issue!: Ref<Issue>;
  parent!: Ref<Comment> | null;
}

declare const Connection: GeneratedConnection<Comment>;
declare const issue: Issue;
declare const comment: Comment;

it("only accepts parent collections containing the connection node", () => {
  const args = { first: 5 };
  void Connection.findByParent(issue, "comments", args);
  void Connection.countByParent(issue, "comments", {});
  void Connection.findByParent(comment, "children", args);
  // @ts-expect-error A node's foreign key is not a parent collection.
  void Connection.findByParent(issue, "issue", args);
  // @ts-expect-error A self-reference is not a collection.
  void Connection.countByParent(comment, "parent", {});
  // @ts-expect-error The collection does not contain comments.
  void Connection.findByParent(issue, "related", args);
  // @ts-expect-error The parent's title is a scalar.
  void Connection.findByParent(issue, "title", args);
  // @ts-expect-error Parent IDs alone cannot supply the relation type.
  void Connection.findByParent(issue.id, "comments", args);
  // @ts-expect-error Ordinary pages do not take a parent option.
  void Connection.find(args, { parent: { issue } });
});

it("limits page and count options for both ordinary and parent reads", () => {
  const args = { first: 1 };
  const options: ConnectionFindOptions<Comment> = {
    where: { issue },
    refresh: true,
    disableIdentityMap: true,
  };
  void Connection.find(args, options);
  expectTypeOf<
    keyof ConnectionCountOptions<Comment>
  >().toEqualTypeOf<"where">();
  void Connection.count({}, { where: { issue } });
  // @ts-expect-error Relations are loaded by the resolver or service.
  void Connection.find(args, { populate: ["issue"] });
  // @ts-expect-error Filters on populated relations could change the page.
  void Connection.findByParent(issue, "comments", args, { populateFilter: {} });
  // @ts-expect-error Partial projections are not supported.
  void Connection.find(args, { fields: ["body"] });
  // @ts-expect-error Use entity-level lazy fields for partial reads.
  void Connection.find(args, { exclude: ["body"] });
  // @ts-expect-error Parent pages share the same options.
  void Connection.findByParent(issue, "comments", args, { exclude: ["issue"] });
  // @ts-expect-error Counts use the active manager's schema.
  void Connection.count({}, { schema: "other" });
  // @ts-expect-error Connection pages always disable ORM filters.
  void Connection.find(args, { filters: ["active"] });
  // @ts-expect-error Counts also have no ORM filter option.
  void Connection.countByParent(issue, "comments", {}, { filters: false });
});

it("requires object predicates for both service and client filters", () => {
  const id = comment.id;
  const where = { id: { $in: [id] } };
  void Connection.find({ first: 1, filter: { issue: issue.id } }, { where });
  void Connection.countByParent(issue, "comments", {
    filter: { $or: [where, { id }] },
  });
  // @ts-expect-error A bare ID is not a connection predicate.
  void Connection.findByParent(issue, "comments", { first: 1 }, { where: id });
  // @ts-expect-error Use an explicit property with $in.
  void Connection.count({}, { where: [id] });
  // @ts-expect-error The page filter must be an object.
  void Connection.find({ first: 1, filter: id });
  // @ts-expect-error The count filter must be an object.
  void Connection.countByParent(issue, "comments", { filter: [id] });
});

it("limits nested pages to the builder's registered order values", () => {
  const { Connection } = new ConnectionBuilder(Comment).build();
  const direction = OrderDirection.DESC;
  void Connection.findByParent(issue, "comments", {
    first: 1,
    orderBy: { field: "id", direction },
  });
  const args = { first: 1, orderBy: { field: "body", direction } } as const;
  // @ts-expect-error Body is not sortable on this connection.
  void Connection.findByParent(issue, "comments", args);
});
