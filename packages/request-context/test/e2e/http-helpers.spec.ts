import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { RequestContext } from "../../src/request-context.js";
import { RequestContextModule } from "../../src/request-context.module.js";
import { cookies } from "../../src/utils/cookies.util.js";
import { headers } from "../../src/utils/headers.util.js";

@Controller()
class TestController {
  @Get()
  readRequestHelpers() {
    const store = cookies();

    store.set("first", "one", { httpOnly: true, path: "/" });
    store.set("second", "two", { sameSite: "lax" });

    return {
      timezone: RequestContext.getTimezone(),
      offset: RequestContext.getTimezoneOffset(new Date("2026-01-01")),
      client: headers().get("x-client"),
      session: store.get("session")?.value,
    };
  }
}

describe("HTTP request helpers", () => {
  it("reads request data and appends separate cookies through Express", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RequestContextModule],
      controllers: [TestController],
    }).compile();
    let app: INestApplication | undefined;

    try {
      app = moduleRef.createNestApplication();
      await app.init();
      await app.listen(0, "127.0.0.1");

      const response = await fetch(await app.getUrl(), {
        headers: {
          cookie: "session=express",
          "x-timezone": "America/New_York",
          "x-client": "integration-test",
        },
      });

      expect(await response.json()).toEqual({
        timezone: "America/New_York",
        offset: 300,
        client: "integration-test",
        session: "express",
      });
      expect(response.headers.getSetCookie()).toEqual([
        "first=one; Path=/; HttpOnly",
        "second=two; Path=/; SameSite=Lax",
      ]);
      for (const [timezone, offset] of [
        ["+08:00", -480],
        ["-03:30", 210],
        ["+05:45", -345],
        ["+00:00", 0],
      ] as const) {
        const fixed = await fetch(await app.getUrl(), {
          headers: { "x-timezone": timezone, "x-timezone-offset": "60" },
        });
        expect(await fixed.json()).toMatchObject({ timezone, offset });
      }
      for (const timezone of ["Mars/Olympus", "+24:00", "-08:60", "-480"]) {
        const fallback = await fetch(await app.getUrl(), {
          headers: { "x-timezone": timezone },
        });
        expect(fallback.status).toBe(200);
        expect(await fallback.json()).toMatchObject({
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      }
    } finally {
      await (app ?? moduleRef).close();
    }
  });
});
