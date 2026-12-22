import { toZodSchema } from "@nest-boot/validator";

import { WorkspaceMemberAddInput } from "./workspace-member-add.input.js";

it.each([undefined, null])(
  "accepts an absent service-account email (%s)",
  (email) => {
    expect(
      toZodSchema(WorkspaceMemberAddInput).safeParse({
        type: "SERVICE_ACCOUNT",
        name: "Bot",
        email,
      }).success,
    ).toBe(true);
  },
);
