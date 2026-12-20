import * as fc from "fast-check";

import type { GraphQLRateLimitDriverInput } from "./drivers/index.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";

describe("GraphQLRateLimitStorage", () => {
  const adjust = vi.fn((_input: GraphQLRateLimitDriverInput) =>
    Promise.resolve({ blocked: false, currentlyAvailable: 80 }),
  );
  const storage = new GraphQLRateLimitStorage(
    { adjust, close: vi.fn() },
    {
      maxCost: 100,
      defaultCost: 0,
      keyPrefix: "graphql-rate-limit",
      restoreRate: 5,
      maximumAvailable: 100,
      getId: () => "client",
    },
  );

  beforeEach(() => {
    adjust.mockClear();
  });

  it("reports a rejected reservation with the original balance and bucket limits", async () => {
    adjust.mockResolvedValueOnce({ blocked: true, currentlyAvailable: 10 });

    await expect(storage.reserve("client", 20)).resolves.toEqual({
      blocked: true,
      currentlyAvailable: 10,
      maximumAvailable: 100,
      restoreRate: 5,
    });
  });

  it("reserves and refunds opposite amounts on the same bucket", async () => {
    const bucket = {
      key: "graphql-rate-limit:client",
      maximumAvailable: 100,
      restoreRate: 5,
    };
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), async (points) => {
        adjust.mockClear();
        await storage.reserve("client", points);
        await storage.refund("client", points);
        expect(adjust.mock.calls).toEqual([
          [{ ...bucket, points: -points }],
          [{ ...bucket, points }],
        ]);
      }),
      { examples: [[0], [1], [100]] },
    );
  });

  it.each(["reserve", "refund"] as const)(
    "rejects invalid %s amounts before touching the driver",
    async (operation) => {
      for (const points of [
        -1,
        Number.NaN,
        Infinity,
        0.5,
        Number.MAX_SAFE_INTEGER + 1,
      ]) {
        await expect(storage[operation]("client", points)).rejects.toThrow(
          RangeError,
        );
      }
      expect(adjust).not.toHaveBeenCalled();
    },
  );
});
