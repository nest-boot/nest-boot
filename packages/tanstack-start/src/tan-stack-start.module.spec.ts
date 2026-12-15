import { Test } from "@nestjs/testing";

import { TanStackStartModule } from "./tan-stack-start.module.js";

it("keeps static imports passive", async () => {
  const ref = await Test.createTestingModule({
    imports: [TanStackStartModule],
  }).compile();
  const app = ref.createNestApplication();
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch(await app.getUrl());
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ message: "Cannot GET /" });
  } finally {
    await app.close();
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

it.each([{ maxRequestBodySize: 0 }, { maxRequestBodySize: 1.5 }])(
  "rejects invalid configuration %o",
  async (options) => {
    await expect(
      Test.createTestingModule({
        imports: [TanStackStartModule.forRoot(options)],
      }).compile(),
    ).rejects.toThrow(TypeError);
  },
);
