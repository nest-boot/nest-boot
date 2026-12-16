import { nestBoot } from "./nest-boot.util.js";

it.each([0, 1.5, Infinity])(
  "rejects a request body limit of %s before generating the server",
  (maxRequestBodySize) => {
    expect(() => nestBoot({ maxRequestBodySize })).toThrow(
      "maxRequestBodySize",
    );
  },
);
