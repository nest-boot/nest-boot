import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";

import { RedisModule } from "../../src/index.js";

describe("RedisModule in-memory socketless integration", () => {
  it("isolates unnamed memory:// stores across sibling containers and releases named stores on shutdown", async () => {
    const [containerA, containerB] = await Promise.all([
      Test.createTestingModule({
        imports: [RedisModule.forRoot({ url: "memory://" })],
      }).compile(),
      Test.createTestingModule({
        imports: [RedisModule.forRoot({ url: "memory://" })],
      }).compile(),
    ]);

    try {
      await Promise.all([containerA.init(), containerB.init()]);
      const redisA = containerA.get(Redis);
      const redisB = containerB.get(Redis);

      await redisA.set("tenant-key", "container-a");
      expect(await redisA.get("tenant-key")).toBe("container-a");
      expect(await redisB.get("tenant-key")).toBeNull();
    } finally {
      await Promise.all([containerA.close(), containerB.close()]);
    }

    const firstNamed = await Test.createTestingModule({
      imports: [RedisModule.forRoot({ url: "memory://module-lifecycle" })],
    }).compile();
    await firstNamed.init();
    await firstNamed.get(Redis).set("ephemeral", "before-shutdown");
    await firstNamed.close();

    const secondNamed = await Test.createTestingModule({
      imports: [RedisModule.forRoot({ url: "memory://module-lifecycle" })],
    }).compile();
    try {
      await secondNamed.init();
      expect(await secondNamed.get(Redis).get("ephemeral")).toBeNull();
    } finally {
      await secondNamed.close();
    }
  });
});
