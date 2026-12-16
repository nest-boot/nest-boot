import { RuleTester } from "@typescript-eslint/rule-tester";

import { toOneRelationReference } from "./to-one-relation-reference.js";

const entity = (decorator: string, type = "Ref<Author>") => `
import type { Ref } from "@mikro-orm/core";
import { ManyToOne, OneToOne as Related } from "@mikro-orm/decorators/legacy";
class Book {
  @${decorator}
  author!: ${type};
}`;

new RuleTester().run("to-one-relation-reference", toOneRelationReference, {
  valid: [
    entity("ManyToOne(() => Author, { ref: true })"),
    entity("Related({ ref: true, nullable: true })", "Ref<Author> | null"),
  ],
  invalid: [
    ...[
      ["ManyToOne()", "ManyToOne({ ref: true })"],
      ["ManyToOne({})", "ManyToOne({ ref: true })"],
      ["ManyToOne(() => Author)", "ManyToOne(() => Author, { ref: true })"],
      [
        "Related(() => Author, author => author.book)",
        "Related(() => Author, author => author.book, { ref: true })",
      ],
      [
        "Related(() => Author, 'book',)",
        "Related(() => Author, 'book', { ref: true },)",
      ],
      [
        "Related({ entity: () => Author })",
        "Related({ ref: true, entity: () => Author })",
      ],
      [
        "ManyToOne(() => Author, { 'ref': false, nullable: true })",
        "ManyToOne(() => Author, { 'ref': true, nullable: true })",
      ],
    ].map(([before, after]) => ({
      code: entity(before),
      output: entity(after),
      errors: [{ messageId: "options" as const }],
    })),
    ...[
      "ManyToOne({ mapToPk: true })",
      "Related({ ...options })",
      "Related({ ref: useRef })",
      "ManyToOne(options)",
      "ManyToOne(() => Author, options)",
    ].map((decorator) => ({
      code: entity(decorator),
      output: null,
      errors: [{ messageId: "options" as const }],
    })),
    {
      code: entity("ManyToOne(() => Author)", "Author"),
      output: null,
      errors: [{ messageId: "type" }, { messageId: "options" }],
    },
  ],
});
