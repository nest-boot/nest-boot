import { serializeRequest } from "./serialize-request.util.js";

describe("serializeRequest", () => {
  it("returns non-objects and query-free requests unchanged", () => {
    expect(serializeRequest(null)).toBeNull();
    expect(serializeRequest<unknown>(undefined)).toBeUndefined();

    const noUrl = { method: "GET" };
    expect(serializeRequest(noUrl)).toBe(noUrl);

    const plain = { method: "GET", url: "/api/users" };
    expect(serializeRequest(plain)).toBe(plain);
  });

  it("strips query string from url while preserving existing Express query object", () => {
    const query = Object.assign(Object.create(null) as Record<string, string>, {
      page: "2",
      token: "secret-token",
    });
    const request = {
      method: "GET",
      query,
      url: "/api/files/logo.png?token=secret-token&page=2",
    };

    const result = serializeRequest(request);

    expect(result.url).toBe("/api/files/logo.png");
    expect(result.query).toBe(query);
  });

  it("omits query when request has no own query property without leaking url query", () => {
    const proto = { query: "" };
    const request = Object.assign(
      Object.create(proto) as { url: string; query?: unknown },
      {
        method: "GET",
        url: "/api/items?token=secret&page=1",
      },
    );

    const result = serializeRequest(request);

    expect(result).toEqual({
      method: "GET",
      url: "/api/items",
    });
    expect(result).not.toHaveProperty("query");
  });

  it("preserves dot segments on origin-form targets and handles hashes and absolute URLs", () => {
    expect(
      serializeRequest({
        query: { page: "2" },
        url: "/files/a/../b?page=2",
      }),
    ).toEqual({
      query: { page: "2" },
      url: "/files/a/../b",
    });

    expect(
      serializeRequest({
        query: { token: "abc" },
        url: "/api/users?token=abc#section",
      }),
    ).toEqual({
      query: { token: "abc" },
      url: "/api/users",
    });

    expect(
      serializeRequest({
        url: "https://example.com/api/files/a.png?token=abc",
      }),
    ).toEqual({
      url: "https://example.com/api/files/a.png",
    });
  });

  it("safely strips query strings from protocol-relative and malformed URLs", () => {
    expect(
      serializeRequest({
        url: "//api/files?token=secret",
      }),
    ).toEqual({
      url: "//api/files",
    });

    expect(
      serializeRequest({
        url: "http://[::1?token=secret",
      }),
    ).toEqual({
      url: "http://[::1",
    });
  });
});
