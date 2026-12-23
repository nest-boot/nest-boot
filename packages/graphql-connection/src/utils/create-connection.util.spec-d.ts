import type { Collection, Ref } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import type { GeneratedConnection } from "../types/generated-connection.type.js";

class Issue extends BaseEntity {
  title!: string;
  comments!: Collection<Comment>;
  related!: Collection<Issue>;
}

class Comment extends BaseEntity {
  body!: string;
  issue!: Ref<Issue>;
  parent!: Ref<Comment> | null;
}

declare const Connection: GeneratedConnection<Comment>;
declare const issue: Issue;
declare const comment: Comment;

it("only accepts fields pointing to the supplied parent", () => {
  const args = { first: 5 };
  void Connection.findByParent(issue, "issue", args, { fields: ["body"] });
  void Connection.findByParent(comment, "parent", args);
  void Connection.countByParent(issue, "issue", {});
  void Connection.countByParent(issue, "comments", {});
  void Connection.findByParent(issue, "comments", args);
  // @ts-expect-error The collection does not contain comments.
  void Connection.findByParent(issue, "related", args);
  // @ts-expect-error Count and page queries must match the same parent type.
  void Connection.countByParent(issue, "parent", {});
  // @ts-expect-error The parent field points to a comment.
  void Connection.findByParent(issue, "parent", args);
  // @ts-expect-error The issue field points to an issue.
  void Connection.findByParent(comment, "issue", args);
  // @ts-expect-error The body is a scalar.
  void Connection.findByParent(issue, "body", args);
  // @ts-expect-error Parent IDs alone cannot supply the relation type.
  void Connection.findByParent(issue.id, "issue", args);
  // @ts-expect-error Ordinary pages do not take a parent option.
  void Connection.find(args, { parent: { issue } });
});

it("accepts explicit population paths without inferring from the page filter", () => {
  void Connection.find({ first: 1 }, { populate: ["issue", "parent.issue"] });
  // @ts-expect-error Connection queries own the population scope.
  void Connection.find({ first: 1 }, { populateWhere: "infer" });
  void Connection.findByParent(
    issue,
    "issue",
    { first: 1 },
    {
      // @ts-expect-error Inferred paths depend on the query plan.
      populate: ["$infer"],
    },
  );
});
