import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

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
          "x-client": "integration-test",
        },
      });

      expect(await response.json()).toEqual({
        client: "integration-test",
        session: "express",
      });
      expect(response.headers.getSetCookie()).toEqual([
        "first=one; Path=/; HttpOnly",
        "second=two; Path=/; SameSite=Lax",
      ]);
    } finally {
      await (app ?? moduleRef).close();
    }
  });
});
