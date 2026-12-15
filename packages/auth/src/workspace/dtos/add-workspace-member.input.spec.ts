import { toZodSchema } from "@nest-boot/validator";

import { AddWorkspaceMemberInput } from "./add-workspace-member.input.js";

it.each([undefined, null])(
  "accepts an absent service-account email (%s)",
  (email) => {
    expect(
      toZodSchema(AddWorkspaceMemberInput).safeParse({
        type: "SERVICE_ACCOUNT",
        name: "Bot",
        email,
      }).success,
    ).toBe(true);
  },
);
