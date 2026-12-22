import "reflect-metadata";

import { toZodSchema } from "@nest-boot/validator";

import { WorkspaceMemberRolesSetInput } from "./workspace-member-roles-set.input.js";

describe("configured validation", () => {
  describe("configurable input validation", () => {
    it("accepts owner role names and leaves grant authorization to the Service", () => {
      const input = Object.assign(new WorkspaceMemberRolesSetInput(), {
        roles: ["owner"],
      });
      expect(
        toZodSchema(WorkspaceMemberRolesSetInput).safeParse(input).success,
      ).toBe(true);
    });
    it.each([[], "owner", [123], undefined])(
      "rejects invalid role list %j",
      (roles) => {
        const input = Object.assign(new WorkspaceMemberRolesSetInput(), {
          roles,
        });
        expect(
          toZodSchema(WorkspaceMemberRolesSetInput).safeParse(input).success,
        ).toBe(false);
      },
    );
  });
});
