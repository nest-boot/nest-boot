import type { Collection, Hidden, Ref } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { expectTypeOf } from "vitest";

import { createHistoryEntity } from "./create-history-entity.util.js";

class Task extends BaseEntity {
  title!: string;
  priority!: number;
  parent!: Ref<Task> | null;
  children!: Collection<Task>;
  history!: Collection<TaskHistory>;
  secret!: Hidden<string>;
}

class TaskHistory extends createHistoryEntity(Task) {}

describe("createHistoryEntity types", () => {
  it("preserves references and narrows field selection", () => {
    class OnlyTitle extends createHistoryEntity(Task, { include: ["title"] }) {}
    class OmitTitle extends createHistoryEntity(Task, { exclude: ["title"] }) {}
    expectTypeOf<TaskHistory["createdAt"]>().toEqualTypeOf<
      BaseEntity["createdAt"]
    >();
    expectTypeOf<TaskHistory>().not.toHaveProperty("changedAt");
    expectTypeOf<TaskHistory>().not.toHaveProperty("version");
    expectTypeOf<TaskHistory["source"]>().toEqualTypeOf<Ref<Task>>();
    expectTypeOf<TaskHistory["parent"]>().toEqualTypeOf<Ref<Task> | null>();
    expectTypeOf<TaskHistory>().not.toHaveProperty("children");
    expectTypeOf<TaskHistory>().not.toHaveProperty("history");
    expectTypeOf<TaskHistory>().not.toHaveProperty("secret");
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
