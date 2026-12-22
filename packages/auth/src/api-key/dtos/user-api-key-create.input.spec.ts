import { toZodSchema } from "@nest-boot/validator";

import { UserApiKeyCreateInput } from "./user-api-key-create.input.js";

it("returns parsed data, preserving valid API key fields and stripping unknown properties", async () => {
  const values = {
    name: "Key",
    expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    prefix: "custom",
    permissions: ["User:Get"],
  };
  const result = await toZodSchema(UserApiKeyCreateInput).parseAsync({
    ...values,
    ownerId: "unexpected-owner",
  });
  expect(result).toEqual(values);
  expect(result).not.toBeInstanceOf(UserApiKeyCreateInput);
});
