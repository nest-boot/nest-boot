import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { JwtService } from "@nest-boot/jwt";
import {
  BadRequestException,
  NotFoundException,
  RequestMethod,
  UnauthorizedException,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";

import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: vi.fn() }));
const getSignedUrlMock = vi.mocked(getSignedUrl);

/**
 * Creates a link service with an isolated storage prefix.
 * @param options - Bucket and redirect settings for this test.
 * @param config - Application route prefix and exclusions.
 * @param jwt - Test signer and verifier.
 * @returns The configured link service.
 */
function createLinks(
  options: FileModuleOptions,
  config?: ApplicationConfig,
  jwt?: JwtService,
) {
  const storage = new FileStorageService({
    s3: { rootPath: "", bucketEndpoint: false, ...options.s3 },
  });
  return new FileLinkService(storage, options, config, jwt);
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("FileLinkService", () => {
  it("signs, parses, and exchanges download URLs while honoring global prefix exclusions", async () => {
    getSignedUrlMock.mockResolvedValueOnce("https://s3.example.com/signed-get");
    const config = new ApplicationConfig();
    config.setGlobalPrefix("api");
    config.setGlobalPrefixOptions({
      exclude: [
        {
          path: "/files/*key",
          pathRegex: /^\/files\/.+$/,
          requestMethod: RequestMethod.POST,
        },
        {
          path: "/files/*key",
          pathRegex: /^\/files\/.+$/,
          requestMethod: RequestMethod.GET,
        },
      ],
    });
    const exp = Math.floor(Date.now() / 1000) + 90;
    const jwt = {
      sign: vi.fn<JwtService["sign"]>().mockResolvedValue("jwt-token"),
      verify: vi.fn<JwtService["verify"]>().mockResolvedValue({
        bucket: "uploads",
        rootPath: "tenant",
        key: "files/2026/01/31/report.pdf",
        exp,
      }),
    } as unknown as JwtService;
    const links = createLinks(
      {
        s3: { bucket: "uploads", rootPath: "tenant" },
        redirect: {
          baseURL: "https://downloads.example.com/gateway/",
          resolveContentType: (key) =>
            key.endsWith(".pdf") ? "application/pdf" : null,
        },
      },
      config,
      jwt,
    );

    const url = await links.createFileDownloadUrl(
      "files/2026/01/31/report.pdf",
      { subject: "user:1", expiresIn: 180 },
    );
    expect(url).toBe(
      "https://downloads.example.com/gateway/files/files/2026/01/31/report.pdf?token=jwt-token",
    );
    expect(links.parseFileDownloadUrl(url)).toBe("files/2026/01/31/report.pdf");
    expect(
      links.parseFileDownloadUrl(
        "/files/files/2026/01/31/report.pdf?token=jwt-token",
      ),
    ).toBe("files/2026/01/31/report.pdf");
    expect(
      links.parseFileDownloadUrl(
        "https://downloads.example.com/files/files/2026/01/31/report.pdf",
      ),
    ).toBeUndefined();
    expect(
      links.parseFileDownloadUrl("/api/files/files/2026/01/31/report.pdf"),
    ).toBeUndefined();
    expect(
      links.parseFileDownloadUrl(
        "https://other.example.com/files/files/2026/01/31/report.pdf",
      ),
    ).toBeUndefined();
    expect(
      links.parseFileDownloadUrl("//evil.example.com/files/a.pdf"),
    ).toBeUndefined();
    expect(
      links.parseFileDownloadUrl("ftp://downloads.example.com/files/a.pdf"),
    ).toBeUndefined();
    expect(links.parseFileDownloadUrl("not a url")).toBeUndefined();
    expect(links.parseFileDownloadUrl("/files/%E0%A4%A")).toBeUndefined();
    expect(links.parseFileDownloadUrl("/files/a%5Cb.pdf")).toBeUndefined();

    await expect(
      links.resolveRedirectUrl("files/2026/01/31/report.pdf", "jwt-token"),
    ).resolves.toBe("https://s3.example.com/signed-get");
    const downloadGetCommand = getSignedUrlMock.mock.calls[0]?.[1];
    expect(downloadGetCommand).toBeInstanceOf(GetObjectCommand);
    expect(downloadGetCommand?.input).toEqual({
      Bucket: "uploads",
      Key: "tenant/files/2026/01/31/report.pdf",
      ResponseCacheControl: "no-store",
      ResponseContentType: "application/pdf",
    });
  });

  it("rejects disabled, malformed, expired, and disallowed download operations", async () => {
    const disabled = createLinks({
      s3: { bucket: "uploads" },
      redirect: { enabled: false },
    });
    expect(disabled.parseFileDownloadUrl("/files/a.txt")).toBeUndefined();
    await expect(
      disabled.createFileDownloadUrl("a.txt", { subject: "user:1" }),
    ).rejects.toThrow("Storage downloads are disabled");
    await expect(disabled.resolveRedirectUrl("a.txt", "token")).rejects.toThrow(
      NotFoundException,
    );

    const withoutJwt = createLinks({ s3: { bucket: "uploads" } });
    await expect(
      withoutJwt.createFileDownloadUrl("a.txt", { subject: "user:1" }),
    ).rejects.toThrow("Storage download links require JwtModule");

    const verify = vi.fn<JwtService["verify"]>();
    const jwt = {
      sign: vi.fn<JwtService["sign"]>(),
      verify,
    } as unknown as JwtService;
    const links = createLinks(
      {
        s3: { bucket: "uploads" },
        redirect: {
          resolveContentType: (key) =>
            key.endsWith(".png") ? "image/png" : null,
        },
      },
      undefined,
      jwt,
    );

    await expect(
      links.createFileDownloadUrl("a.png", { subject: "   " }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      links.createFileDownloadUrl("a.png", {
        subject: "user:1",
        expiresIn: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      links.createFileDownloadUrl("", { subject: "user:1" }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      links.createFileDownloadUrl("blocked.txt", { subject: "user:1" }),
    ).rejects.toThrow(BadRequestException);

    await expect(links.resolveRedirectUrl("a.png", undefined)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(links.resolveRedirectUrl("a\\b.png", "token")).rejects.toThrow(
      UnauthorizedException,
    );

    verify.mockResolvedValueOnce({ bucket: "uploads", key: "a.png" });
    await expect(links.resolveRedirectUrl("a.png", "token")).rejects.toThrow(
      UnauthorizedException,
    );

    verify.mockResolvedValueOnce({
      bucket: "uploads",
      key: "a.png",
      exp: Math.floor(Date.now() / 1000) - 1,
    });
    await expect(links.resolveRedirectUrl("a.png", "token")).rejects.toThrow(
      UnauthorizedException,
    );

    verify.mockResolvedValueOnce({
      bucket: "uploads",
      key: "blocked.txt",
      exp: Math.floor(Date.now() / 1000) + 60,
    });
    await expect(
      links.resolveRedirectUrl("blocked.txt", "token"),
    ).rejects.toThrow(UnauthorizedException);

    // Forces attachment ResponseContentDisposition for active/non-previewable MIME types
    getSignedUrlMock.mockResolvedValueOnce("https://s3.example.com/signed-svg");
    const svgLinks = createLinks({ s3: { bucket: "uploads" } }, undefined, jwt);
    verify.mockResolvedValueOnce({
      bucket: "uploads",
      key: "vector.svg",
      exp: Math.floor(Date.now() / 1000) + 60,
    });
    await expect(
      svgLinks.resolveRedirectUrl("vector.svg", "token"),
    ).resolves.toBe("https://s3.example.com/signed-svg");
    expect(getSignedUrlMock.mock.calls.at(-1)?.[1]?.input).toMatchObject({
      Key: "vector.svg",
      ResponseCacheControl: "no-store",
      ResponseContentDisposition: "attachment",
    });
  });
});
it("validates redirect options", () => {
  expect(() =>
    createLinks({
      s3: { bucket: "test-bucket" },
      redirect: { baseURL: "ftp://files.example.com" },
    }),
  ).toThrow("File redirect baseURL must use HTTP or HTTPS");
  expect(() =>
    createLinks({
      s3: { bucket: "test-bucket" },
      redirect: { baseURL: "https://files.example.com/prefix?bad=1" },
    }),
  ).toThrow("File redirect baseURL must not include query or hash");
  expect(() =>
    createLinks({
      s3: { bucket: "test-bucket" },
      redirect: { expiresIn: 604_801 },
    }),
  ).toThrow("File redirect expiresIn must be between 1 and 604800 seconds");
});
