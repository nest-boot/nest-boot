import { of } from "rxjs";

import { LoggingInterceptor } from "./logger.interceptor.js";
import type { Logger } from "./logger.js";

describe("LoggingInterceptor", () => {
  it("assigns route bindings for HTTP requests", () => {
    const handler = () => undefined;
    class TestController {}
    const assign = vi.fn();
    const handle = vi.fn(() => of("ok"));
    const interceptor = new LoggingInterceptor({ assign } as unknown as Logger);
    const context = {
      getClass: vi.fn(() => TestController),
      getHandler: vi.fn(() => handler),
      getType: vi.fn(() => "http"),
      switchToHttp: vi.fn(() => ({
        getRequest: () => ({
          route: {
            path: "/test",
          },
        }),
      })),
    };

    interceptor.intercept(context as never, { handle }).subscribe();

    expect(assign).toHaveBeenCalledWith({
      route: {
        controller: "TestController",
        handler: "handler",
        path: "/test",
      },
    });
    expect(handle).toHaveBeenCalledTimes(1);
  });

  it("skips route bindings for non-HTTP requests", () => {
    const assign = vi.fn();
    const handle = vi.fn(() => of("ok"));
    const interceptor = new LoggingInterceptor({ assign } as unknown as Logger);
    const context = {
      getType: vi.fn(() => "rpc"),
    };

    interceptor.intercept(context as never, { handle });

    expect(assign).not.toHaveBeenCalled();
    expect(handle).toHaveBeenCalledTimes(1);
  });
});
