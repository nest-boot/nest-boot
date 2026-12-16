import { Test } from "@nestjs/testing";

import { TanStackStartModule } from "./tan-stack-start.module.js";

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

it("rejects a server entry without a Fetch handler before listening", async () => {
  const ref = await Test.createTestingModule({
    imports: [TanStackStartModule.forRoot()],
  }).compile();
  const app = ref.createNestApplication();
  try {
    expect(() => {
      TanStackStartModule.attach(app, { fetch: null } as never);
    }).toThrow("fetch()");
  } finally {
    await app.close();
  }
});
