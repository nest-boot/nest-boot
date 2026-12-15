import type { IncomingMessage, ServerResponse } from "node:http";

import {
  BadRequestException,
  Controller,
  Get,
  Module,
  RequestMethod,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { MiddlewareManager, MiddlewareModule } from "../../src/index.js";

@Controller("items")
class ItemsController {
  @Get()
  list() {
    return "controller";
  }
}

@Module({ imports: [MiddlewareModule], controllers: [ItemsController] })
class AppModule {
  constructor(middlewareManager: MiddlewareManager) {
    middlewareManager.use(
      (req: IncomingMessage, res: ServerResponse, next) => {
        res.setHeader("x-route", req.url ?? "");
        res.setHeader("x-count", Number(res.getHeader("x-count") ?? 0) + 1);
        next();
      },
      {
        include: ["/api/auth", "/api/auth/login", "/v1/items"],
        exclude: [{ path: "/api/auth/logout", method: RequestMethod.POST }],
      },
    );
    middlewareManager.use(
      () => Promise.reject(new BadRequestException("invalid")),
      {
        include: ["/reject"],
      },
    );
    middlewareManager.useFallback(
      (req: IncomingMessage, res: ServerResponse, next) => {
        if (req.url === "/v1/missing") {
          next();
          return;
        }
        res.end("fallback");
      },
    );
  }
}

it("preserves absolute paths, Nest routing, exception handling and the final 404", async () => {
  const ref = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = ref.createNestApplication();
  app.setGlobalPrefix("v1");
  try {
    await app.listen(0, "127.0.0.1");
    const origin = await app.getUrl();
    const items = await fetch(origin + "/v1/items");
    expect(items.headers.get("x-route")).toBe("/v1/items");
    expect(await items.text()).toBe("controller");
    for (const path of [
      "/api/auth",
      "/api/auth/login?next=%2F",
      "/api/auth/logout",
    ]) {
      const response = await fetch(origin + path);
      expect(response.headers.get("x-route")).toBe(path);
      expect(response.headers.get("x-count")).toBe("1");
      expect(await response.text()).toBe("fallback");
    }
    for (const path of ["/api/auth/logout", "/api/author", "/v1/api/auth"]) {
      const response = await fetch(origin + path, { method: "POST" });
      expect(response.headers.has("x-route")).toBe(false);
      expect(await response.text()).toBe("fallback");
    }
    expect((await fetch(origin + "/reject")).status).toBe(400);
    expect((await fetch(origin + "/v1/missing")).status).toBe(404);
  } finally {
    await app.close();
  }
});
