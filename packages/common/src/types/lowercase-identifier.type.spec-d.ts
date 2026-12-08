import { expectTypeOf } from "vitest";

import type {
  KebabCaseIdentifier,
  LowercaseIdentifier,
  SnakeCaseIdentifier,
} from "../index.js";

describe("LowercaseIdentifier type contracts", () => {
  it("validates separator-free, snake_case, and kebab-case ASCII identifiers", () => {
    type ValidPlain = "a" | "id" | "level2" | "oauth2token";
    type InvalidPlain =
      | ""
      | "Id"
      | "ID"
      | "started_at"
      | "super-admin"
      | "2admin"
      | "author.name"
      | "admin ";

    expectTypeOf<LowercaseIdentifier<ValidPlain>>().toEqualTypeOf<ValidPlain>();
    expectTypeOf<LowercaseIdentifier<InvalidPlain>>().toEqualTypeOf<never>();
    expectTypeOf<LowercaseIdentifier<string>>().toEqualTypeOf<never>();
    expectTypeOf<LowercaseIdentifier<`a${string}`>>().toEqualTypeOf<never>();
    expectTypeOf<LowercaseIdentifier<never>>().toEqualTypeOf<never>();

    type ValidSnake =
      | "a"
      | "id"
      | "started_at"
      | "last_used_at"
      | "oauth2_id"
      | "v2_api_3";
    type InvalidSnake =
      | ""
      | "startedAt"
      | "StartedAt"
      | "STARTED_AT"
      | "started-at"
      | "_started_at"
      | "started_at_"
      | "started__at"
      | "started___at"
      | "2started_at"
      | "author.name"
      | "started at"
      | "started_at\n"
      | "字段";

    expectTypeOf<SnakeCaseIdentifier<ValidSnake>>().toEqualTypeOf<ValidSnake>();
    expectTypeOf<SnakeCaseIdentifier<InvalidSnake>>().toEqualTypeOf<never>();
    expectTypeOf<
      SnakeCaseIdentifier<"id" | "started_at" | "startedAt">
    >().toEqualTypeOf<"id" | "started_at">();
    expectTypeOf<SnakeCaseIdentifier<string>>().toEqualTypeOf<never>();
    expectTypeOf<
      SnakeCaseIdentifier<`started_${string}`>
    >().toEqualTypeOf<never>();
    expectTypeOf<SnakeCaseIdentifier<never>>().toEqualTypeOf<never>();

    type ValidKebab = "a" | "owner" | "super-admin" | "user-api-key" | "v2-id";
    type InvalidKebab =
      | ""
      | "Owner"
      | "super_admin"
      | "-admin"
      | "admin-"
      | "super--admin"
      | "super---admin"
      | "2admin";

    expectTypeOf<KebabCaseIdentifier<ValidKebab>>().toEqualTypeOf<ValidKebab>();
    expectTypeOf<KebabCaseIdentifier<InvalidKebab>>().toEqualTypeOf<never>();
  });
});
