import { MiddlewareManager } from "@nest-boot/middleware";
import { Test } from "@nestjs/testing";

import { TanStackStartMiddleware } from "./middlewares/tan-stack-start.middleware.js";
import { TanStackStartModule } from "./tan-stack-start.module.js";

it("keeps static imports passive", async () => {
  const ref = await Test.createTestingModule({
    imports: [TanStackStartModule],
  }).compile();
  try {
    expect(
      ref
        .get(MiddlewareManager)
        .middlewareConfigMap.has(ref.get(TanStackStartMiddleware)),
    ).toBe(false);
  } finally {
    await ref.close();
  }
});

it("allows CLI initialization without the web build", async () => {
  const ref = await Test.createTestingModule({
    imports: [TanStackStartModule.forRoot()],
  }).compile();
  try {
    await ref.init();
  } finally {
    await ref.close();
  }
});

it.each([{ maxRequestBodySize: 0 }, { exclude: ["api/*"] }])(
  "rejects invalid configuration %o",
  async (options) => {
    await expect(
      Test.createTestingModule({
        imports: [TanStackStartModule.forRoot(options)],
      }).compile(),
    ).rejects.toThrow(TypeError);
  },
);
