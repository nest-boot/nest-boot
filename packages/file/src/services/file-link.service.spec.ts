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
 * @param downloadPath - Registered download path, or null when disabled.
 * @returns The configured link service.
 */
function createLinks(
  options: FileModuleOptions,
  config?: ApplicationConfig,
  jwt: Pick<JwtService, "sign" | "verify"> = { sign: vi.fn(), verify: vi.fn() },
  downloadPath: string | null = "files",
) {
  const storage = FileStorageService.fromOptions({
    s3: { rootPath: "", bucketEndpoint: false, ...options.s3 },
  });
  return new FileLinkService(
    storage,
    jwt,
    options,
    config,
    downloadPath ?? undefined,
  );
}

const keyBase = "files/2026/01/31/019b7cd3-9dad-71d1-80b4-00c04fd430c8";
const pdfKey = `${keyBase}.pdf`;
const pngKey = `${keyBase}.png`;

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
        key: pdfKey,
        mimeType: "application/pdf",
        exp,
      }),
    };
    const links = createLinks(
      {
        s3: { bucket: "uploads", rootPath: "tenant" },
        redirect: { baseURL: "https://downloads.example.com/gateway/" },
      },
      config,
      jwt,
    );

    const url = await links.createFileDownloadUrl(pdfKey, {
      subject: "user:1",
      mimeType: "application/pdf",
      expiresIn: 180,
    });
    expect(url).toBe(
      `https://downloads.example.com/gateway/files/${pdfKey}?token=jwt-token`,
    );
    expect(links.parseFileDownloadUrl(url)).toBe(pdfKey);
    expect(links.parseFileDownloadUrl(`/files/${pdfKey}?token=jwt-token`)).toBe(
      pdfKey,
    );
    expect(
      links.parseFileDownloadUrl(
        `https://downloads.example.com/files/${pdfKey}`,
      ),
    ).toBeUndefined();
    expect(links.parseFileDownloadUrl(`/api/files/${pdfKey}`)).toBeUndefined();
    expect(
      links.parseFileDownloadUrl(`https://other.example.com/files/${pdfKey}`),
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

    await expect(links.resolveRedirectUrl(pdfKey, "jwt-token")).resolves.toBe(
      "https://s3.example.com/signed-get",
    );
    const downloadGetCommand = getSignedUrlMock.mock.calls[0]?.[1];
    expect(downloadGetCommand).toBeInstanceOf(GetObjectCommand);
    expect(downloadGetCommand?.input).toEqual({
      Bucket: "uploads",
      Key: `tenant/${pdfKey}`,
      ResponseCacheControl: "no-store",
      ResponseContentType: "application/pdf",
      ResponseContentDisposition: "inline",
    });
  });

  it("rejects disabled, malformed, expired, and disallowed download operations", async () => {
    const disabled = createLinks(
      { s3: { bucket: "uploads" } },
      undefined,
      undefined,
      null,
    );
    expect(disabled.parseFileDownloadUrl("/files/a.txt")).toBeUndefined();
    await expect(
      disabled.createFileDownloadUrl("a.txt", { subject: "user:1" }),
    ).rejects.toThrow("Storage downloads are disabled");
    await expect(disabled.resolveRedirectUrl("a.txt", "token")).rejects.toThrow(
      NotFoundException,
    );

    const verify = vi.fn<JwtService["verify"]>();
    const jwt = {
      sign: vi.fn<JwtService["sign"]>(),
      verify,
    };
    const links = createLinks({ s3: { bucket: "uploads" } }, undefined, jwt);

    await expect(
      links.createFileDownloadUrl(pngKey, { subject: "   " }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      links.createFileDownloadUrl(pngKey, {
        subject: "user:1",
        expiresIn: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      links.createFileDownloadUrl("", { subject: "user:1" }),
    ).rejects.toThrow(BadRequestException);

    await expect(links.resolveRedirectUrl(pngKey, undefined)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(links.resolveRedirectUrl("a\\b.png", "token")).rejects.toThrow(
      UnauthorizedException,
    );

    verify.mockResolvedValueOnce({ bucket: "uploads", key: pngKey });
    await expect(links.resolveRedirectUrl(pngKey, "token")).rejects.toThrow(
      UnauthorizedException,
    );

    verify.mockResolvedValueOnce({
      bucket: "uploads",
      key: pngKey,
      exp: Math.floor(Date.now() / 1000) - 1,
    });
    await expect(links.resolveRedirectUrl(pngKey, "token")).rejects.toThrow(
      UnauthorizedException,
    );

    for (const key of [
      "404",
      "tmp/invalid.png",
      "files/2026/01/31/not-a-file-id.png",
      "files/2026/01/31/nested/file.png",
    ]) {
      await expect(
        links.createFileDownloadUrl(key, { subject: "user:1" }),
      ).rejects.toThrow(BadRequestException);
      await expect(links.resolveRedirectUrl(key, "token")).rejects.toThrow(
        UnauthorizedException,
      );
    }
    expect(getSignedUrlMock).not.toHaveBeenCalled();
  });

  it("keeps temporary and permanent signing inputs separate", async () => {
    const sign = vi.fn<JwtService["sign"]>();
    const links = createLinks({ s3: { bucket: "uploads" } }, undefined, {
      sign,
      verify: vi.fn(),
    });
    const key = "tmp/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png";
    await expect(
      links.createFileDownloadUrl(key, { subject: "user:1" }),
    ).rejects.toThrow(BadRequestException);
    for (const invalid of [
      pngKey,
      "tmp/invalid.png",
      "tmp/../" + key,
      "/files/" + key,
    ]) {
      await expect(
        links.createTemporaryFileDownloadUrl(invalid, {}),
      ).rejects.toThrow(BadRequestException);
    }
    await expect(
      links.createTemporaryFileDownloadUrl(key, { expiresIn: 0 }),
    ).rejects.toThrow(BadRequestException);
    expect(sign).not.toHaveBeenCalled();
  });

  it.each([
    ["image/webp", "image/webp", "inline"],
    ["Video/MP4; codecs=avc1", "video/mp4", "inline"],
    ["application/pdf", "application/pdf", "inline"],
    ["image/svg+xml", "image/svg+xml", "attachment"],
    ["text/html", "text/html", "attachment"],
    [undefined, "application/octet-stream", "attachment"],
    ["audio/invalid type", "application/octet-stream", "attachment"],
  ])(
    "uses the signed MIME type %s independently of the extension",
    async (mimeType, contentType, disposition) => {
      const jwt = {
        sign: vi.fn(),
        verify: vi.fn().mockResolvedValue({
          bucket: "uploads",
          key: pngKey,
          mimeType,
          exp: Math.floor(Date.now() / 1000) + 60,
        }),
      };
      const links = createLinks({ s3: { bucket: "uploads" } }, undefined, jwt);
      await links.resolveRedirectUrl(pngKey, "token");
      expect(getSignedUrlMock.mock.calls[0]?.[1]?.input).toMatchObject({
        ResponseContentType: contentType,
        ResponseContentDisposition: disposition,
      });
    },
  );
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
