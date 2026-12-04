import { AbilityBuilder } from "@casl/ability";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { AuthAbility } from "./auth.ability.js";
class Post {}
describe("AuthAbility", () => {
  it("supports Mongo conditions and field restrictions", () => {
    const builder = new AbilityBuilder(AuthAbility);
    builder.can("publish", Post, ["title"], { authorId: "user-1" });
    const ability = builder.build();
    expect(ability).toBeInstanceOf(AuthAbility);
    expect(
      ability.can(
        "publish",
        Object.assign(new Post(), { authorId: "user-1" }),
        "title",
      ),
    ).toBe(true);
    expect(
      ability.can(
        "publish",
        Object.assign(new Post(), { authorId: "user-2" }),
        "title",
      ),
    ).toBe(false);
    expect(
      ability.can(
        "publish",
        Object.assign(new Post(), { authorId: "user-1" }),
        "secret",
      ),
    ).toBe(false);
  });
  it("uses one request-context token", async () => {
    const ability = new AuthAbility();
    await RequestContext.run(
      () => {
        RequestContext.set(AuthAbility, ability);
        expect(RequestContext.get(AuthAbility)).toBe(ability);
      },
      { type: "test" },
    );
  });
});

describe("AuthAbility.authorize", () => {
  it("checks conditions and fields directly without a request context", () => {
    const builder = new AbilityBuilder(AuthAbility);
    builder.can("update", Post, ["title"], { authorId: "user-1" });
    const ability = builder.build();
    const ownPost = Object.assign(new Post(), { authorId: "user-1" });
    const otherPost = Object.assign(new Post(), { authorId: "user-2" });
    expect(() => {
      ability.authorize("update", ownPost);
    }).not.toThrow();
    expect(() => {
      ability.authorize("update", ownPost, "title");
    }).not.toThrow();
    expect(() => {
      ability.authorize("update", ownPost, "secret");
    }).toThrow(ForbiddenException);
    expect(() => {
      ability.authorize("update", otherPost, "title");
    }).toThrow(ForbiddenException);
    try {
      ability.authorize("delete", ownPost);
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getStatus()).toBe(403);
    }
  });
});

describe("AuthAbility unrestricted permissions", () => {
  const manage = { action: "manage", subject: Post };
  const own = { ...manage, conditions: { createdBy: "me" } };
  const title = { ...manage, fields: ["title"] };

  it.each([
    { name: "no grant", rules: [] },
    { name: "only owned records", rules: [own] },
    { name: "only the title field", rules: [title] },
    { name: "another resource", rules: [{ ...manage, subject: "Project" }] },
    { name: "a record exception", rules: [manage, { ...own, inverted: true }] },
    {
      name: "a field exception",
      rules: [manage, { ...title, inverted: true }],
    },
    {
      name: "a scoped grant after a denial",
      rules: [manage, { ...manage, inverted: true }, own],
    },
  ])("denies unrestricted management with $name", ({ rules }) => {
    const ability = new AuthAbility(rules);
    expect(ability.canUnrestricted("manage", Post)).toBe(false);
    expect(() => {
      ability.authorizeUnrestricted("manage", Post);
    }).toThrow(ForbiddenException);
  });

  it.each([
    { name: "the resource class", rules: [manage] },
    { name: "all resources", rules: [{ ...manage, subject: "all" }] },
    { name: "an additional conditional grant", rules: [manage, own] },
    {
      name: "a grant overriding an earlier restriction",
      rules: [{ ...title, inverted: true }, manage],
    },
  ])("allows unrestricted management with $name", ({ rules }) => {
    const ability = new AuthAbility(rules);
    expect(ability.canUnrestricted("manage", Post)).toBe(true);
    expect(() => {
      ability.authorizeUnrestricted("manage", Post);
    }).not.toThrow();
  });

  it("checks the requested action and honors CASL's manage wildcard", () => {
    const publish = { action: "publish", subject: Post };
    expect(() => {
      new AuthAbility([publish]).authorizeUnrestricted("publish", Post);
    }).not.toThrow();
    expect(() => {
      new AuthAbility([publish]).authorizeUnrestricted("delete", Post);
    }).toThrow(ForbiddenException);
    expect(() => {
      new AuthAbility([manage]).authorizeUnrestricted("publish", Post);
    }).not.toThrow();
  });
});
