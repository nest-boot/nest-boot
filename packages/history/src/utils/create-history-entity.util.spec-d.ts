import type { Collection, Hidden, Ref } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import { createHistoryEntity } from "./create-history-entity.util.js";

class Task extends BaseEntity {
  title!: string;
  priority!: number;
  parent!: Ref<Task> | null;
  children!: Collection<Task>;
  secret!: Hidden<string>;
}

describe("createHistoryEntity types", () => {
  it("preserves references and narrows field selection", () => {
    class All extends createHistoryEntity(Task) {}
    class OnlyTitle extends createHistoryEntity(Task, { include: ["title"] }) {}
    class OmitTitle extends createHistoryEntity(Task, { exclude: ["title"] }) {}
    expectTypeOf<All["createdAt"]>().toEqualTypeOf<BaseEntity["createdAt"]>();
    expectTypeOf<All>().not.toHaveProperty("changedAt");
    expectTypeOf<All>().not.toHaveProperty("version");
    expectTypeOf<All["source"]>().toEqualTypeOf<Ref<Task>>();
    expectTypeOf<All["parent"]>().toEqualTypeOf<Ref<Task> | null>();
    expectTypeOf<All>().not.toHaveProperty("children");
    expectTypeOf<All>().not.toHaveProperty("secret");
    expectTypeOf<OnlyTitle["title"]>().toEqualTypeOf<string>();
    expectTypeOf<OnlyTitle>().not.toHaveProperty("priority");
    expectTypeOf<OmitTitle["priority"]>().toEqualTypeOf<number>();
    expectTypeOf<OmitTitle>().not.toHaveProperty("title");
    // @ts-expect-error Unknown properties cannot be selected
    createHistoryEntity(Task, { include: ["typo"] });
    // @ts-expect-error A field selection has only one mode
    createHistoryEntity(Task, { include: ["priority"], exclude: ["title"] });
    // @ts-expect-error History owns its identity and timestamps
    createHistoryEntity(Task, { include: ["id"] });
  });
});
