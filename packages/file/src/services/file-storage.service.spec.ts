import { createHash } from "node:crypto";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { JwtService } from "@nest-boot/jwt";
import { BadRequestException } from "@nestjs/common";

import { DEFAULT_FILE_UPLOAD_LIMITS } from "../file-upload-limits.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import { FileLinkService } from "./file-link.service.js";
import { FileStorageService } from "./file-storage.service.js";

vi.mock("@aws-sdk/s3-presigned-post", () => ({
  createPresignedPost: vi.fn(),
}));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: vi.fn() }));
vi.mock("../utils/fetch-external-file.util.js", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../utils/fetch-external-file.util.js")
    >();
  return {
    ...actual,
    fetchExternalFile: vi.fn(),
  };
});

const createPresignedPostMock = vi.mocked(createPresignedPost);
const getSignedUrlMock = vi.mocked(getSignedUrl);

const UUID_A = "550e8400-e29b-41d4-a716-446655440000";
const UUID_B = "019b7cd3-9dad-71d1-80b4-00c04fd430c8";
const UUID_C = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const UUID_D = "8f14e45f-ceea-467a-a9a1-3b7e6b21a9e2";
const UUID_E = "9b2e5f1a-4c3d-4e8f-8a1b-2c3d4e5f6a7b";

/**
 * Exercises the S3 preparation and copy independently of the file repository.
 * @param storage - Storage under test.
 * @param url - Signed or external source.
 * @returns The copied destination key.
 */
async function copyFromUrl(storage: FileStorageService, url: string) {
  const upload = await storage.prepareUpload({ url }, false);
  await upload.copy();
  return upload.key;
}

/**
 * Runs the object-storage half of a server upload in isolation.
 * @param storage - S3 service under test.
 * @param data - Server-side file contents.
 * @param options - MIME type and S3 options.
 * @returns The generated destination key.
 */
async function copyServerFile(
  storage: FileStorageService,
  data: FileData,
  options: UploadFileOptions,
) {
  const prepared = await storage.prepareUpload({ data, options }, false);
  await prepared.copy();
  return prepared.key;
}

describe("FileStorageService", () => {
  beforeEach(() => {
    for (const name of [
      "AWS_ENDPOINT_URL",
      "AWS_ENDPOINT_URL_S3",
      "S3_ACCESS_KEY_ID",
      "S3_BUCKET",
      "S3_BUCKET_ENDPOINT",
      "S3_ENDPOINT_URL",
      "S3_FORCE_PATH_STYLE",
      "S3_INTERNAL_BUCKET_ENDPOINT",
      "S3_INTERNAL_ENDPOINT_URL",
      "S3_REGION",
      "S3_ROOT_PATH",
      "S3_SECRET_ACCESS_KEY",
    ]) {
      vi.stubEnv(name, "");
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("uses independent bucket endpoints for external presigning and internal S3 operations", async () => {
    const validQuery = freshAmzSignedQuery("1");
    const resourceUrl = `https://uploads.public.example.com/assets/tmp/${UUID_A}.png${validQuery}`;
    getSignedUrlMock
      .mockResolvedValueOnce(
        "https://uploads.public.example.com/file.txt?signature=test",
      )
      .mockResolvedValueOnce(resourceUrl);
    createPresignedPostMock.mockResolvedValueOnce({
      fields: { bucket: "uploads", key: `tmp/${UUID_A}.png` },
      url: "https://uploads.uploads.public.example.com/assets",
    });
    const exp = Math.floor(Date.now() / 1000) + 120;
    const jwt = {
      sign: vi.fn<JwtService["sign"]>(),
      verify: vi.fn<JwtService["verify"]>().mockResolvedValue({
        bucket: "uploads",
        exp,
        key: `files/2026/01/31/${UUID_A}.txt`,
      }),
    };
    const storage = FileStorageService.fromOptions({
      s3: {
        bucket: "uploads",
        bucketEndpoint: true,
        endpointUrl: "https://uploads.public.example.com/assets/",
        internalBucketEndpoint: true,
        internalEndpointUrl: "https://uploads.internal.example.com/storage/",
        region: "us-east-1",
      },
    });
    const links = new FileLinkService(storage, jwt, {}, undefined, {
      enabled: true,
      path: "files",
    });
    const { internalClient } = storageClients(storage);
    const send = vi.fn((command: unknown) =>
      Promise.resolve(
        command instanceof HeadObjectCommand
          ? {
              ContentLength: 10,
              ETag: '"public"',
              Metadata: stagedTokenMetadata(validQuery),
            }
          : {},
      ),
    );
    internalClient.send = send as S3Client["send"];

    const key = await copyServerFile(storage, "content", {
      contentType: "text/plain",
    });
    await storage.deleteObject(key);
    await links.resolveRedirectUrl(
      `files/2026/01/31/${UUID_A}.txt`,
      "jwt-token",
    );
    const uploadTarget = await storage.createTemporaryFileUploadUrl({
      name: "photo.png",
      fileSize: 64,
      mimeType: "image/png",
    });

    expect(uploadTarget.url).toBe("https://uploads.public.example.com/assets/");
    expect(uploadTarget.resourceUrl).toBe(resourceUrl);

    const promotedPublic = await copyFromUrl(storage, uploadTarget.resourceUrl);
    expect(promotedPublic).toMatch(
      /^files\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\.png$/,
    );
    expect(promotedPublic).not.toContain(UUID_A);
    // Internal endpoint URLs are rejected on untrusted promotion rather than leaked to external fetch
    await expect(
      copyFromUrl(
        storage,
        `https://uploads.internal.example.com/storage/tmp/${UUID_B}.png${validQuery}`,
      ),
    ).rejects.toThrow("Invalid or expired temporary file URL");

    expect(commandAt(send, 0, PutObjectCommand).input.Bucket).toBe(
      "https://uploads.internal.example.com/storage",
    );
    expect(commandAt(send, 0, PutObjectCommand).input.CacheControl).toBe(
      "no-store",
    );
    expect(commandAt(send, 3, DeleteObjectCommand).input.Bucket).toBe(
      "https://uploads.internal.example.com/storage",
    );
    expect(commandAt(send, 4, HeadObjectCommand).input.Bucket).toBe(
      "https://uploads.internal.example.com/storage",
    );
    expect(commandAt(send, 5, CopyObjectCommand).input.Bucket).toBe(
      "https://uploads.internal.example.com/storage",
    );
  });

  it("enforces 1 GB and configured upload.limits constraints when promoting temporary URLs", async () => {
    const maxCopySize = 1_073_741_824;
    const signedQuery = freshAmzSignedQuery("valid");
    const validMeta = stagedTokenMetadata(signedQuery);
    const s3 = {
      bucket: "test-bucket",
      endpointUrl: "http://s3.local:9000",
      forcePathStyle: true,
    };
    const { send, storage } = createStorage({ s3 });
    send
      .mockResolvedValueOnce({
        ETag: '"staged"',
        ContentLength: maxCopySize,
        ContentType: "image/png",
        Metadata: validMeta,
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentLength: maxCopySize + 1,
        Metadata: validMeta,
      })
      .mockResolvedValueOnce({ Metadata: validMeta });

    await expect(
      copyFromUrl(
        storage,
        `http://s3.local:9000/test-bucket/tmp/${UUID_A}.png${signedQuery}`,
      ),
    ).resolves.toMatch(/^files\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    await expect(
      copyFromUrl(
        storage,
        `http://s3.local:9000/test-bucket/tmp/${UUID_B}.bin${signedQuery}`,
      ),
    ).rejects.toThrow("exceeds the 1 GB limit");
    await expect(
      copyFromUrl(
        storage,
        `http://s3.local:9000/test-bucket/tmp/${UUID_C}.bin${signedQuery}`,
      ),
    ).rejects.toThrow("did not return a content length");

    const constrained = createStorage({
      s3,
      upload: { limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }] },
    });
    constrained.send
      .mockResolvedValueOnce({
        ContentLength: 2048,
        ContentType: "image/png",
        Metadata: validMeta,
      })
      .mockResolvedValueOnce({
        ContentLength: 512,
        ContentType: "application/pdf",
        Metadata: validMeta,
      });
    await expect(
      copyFromUrl(
        constrained.storage,
        `http://s3.local:9000/test-bucket/tmp/${UUID_D}.png${signedQuery}`,
      ),
    ).rejects.toThrow("Temporary file exceeds maximum size");
    await expect(
      copyFromUrl(
        constrained.storage,
        `http://s3.local:9000/test-bucket/tmp/${UUID_E}.pdf${signedQuery}`,
      ),
    ).rejects.toThrow("does not meet the requirements");
  });

  describe("staging and promoting managed files", () => {
    it.each([
      [`tmp/${UUID_A}.png`, true],
      [`tmp/${UUID_A}`, true],
      [`tmp/${UUID_B}.png`, true],
      [`tmp/${UUID_B}`, true],
      [`files/2026/11/28/${UUID_A}.png`, false],
      [`tmp/nested/${UUID_A}.png`, false],
      [`tmp/${UUID_A}.png/child`, false],
      ["tmp/avatar.png", false],
      ["not a URL", false],
      ["ftp://bucket.s3.local/uploads/tmp/image.png", false],
    ])("recognizes %s as temporary: %s", async (keyOrUrl, expected) => {
      const storage = FileStorageService.fromOptions({
        s3: { bucket: "uploads" },
      });

      await expect(storage.isTemporaryFile(keyOrUrl)).resolves.toBe(expected);
    });

    it.each([
      [["image/*"], "image/png", true],
      [["image/png", "application/pdf"], "application/pdf", true],
      [["image/{png,jpeg}"], "image/jpeg", true],
      [["image/@(png|jpeg)"], "image/png", true],
      [["image/*"], "application/pdf", false],
      [["image/{png,jpeg}"], "image/gif", false],
      [[], "image/png", false],
    ])(
      "matches MIME patterns %j against %s",
      async (patterns, mimeType, allowed) => {
        createPresignedPostMock.mockResolvedValueOnce({
          fields: { key: "tmp/generated", Policy: "policy" },
          url: "https://bucket.s3.local/uploads",
        });
        getSignedUrlMock.mockResolvedValueOnce(
          "https://bucket.s3.local/uploads/tmp/generated?X-Amz-Signature=1",
        );
        const storage = FileStorageService.fromOptions({
          s3: { bucket: "uploads" },
          upload: { limits: [{ fileSize: 1024, mimeTypes: patterns }] },
        });
        const result = storage.createTemporaryFileUploadUrl({
          fileSize: 512,
          mimeType,
          name: "upload",
        });

        if (allowed) {
          await expect(result).resolves.toMatchObject({
            resourceUrl:
              "https://bucket.s3.local/uploads/tmp/generated?X-Amz-Signature=1",
          });
          expect(createPresignedPostMock).toHaveBeenCalledOnce();
        } else {
          await expect(result).rejects.toBeInstanceOf(BadRequestException);
          expect(createPresignedPostMock).not.toHaveBeenCalled();
        }
      },
    );

    it("creates constrained temporary file upload targets with resourceUrl", async () => {
      createPresignedPostMock
        .mockResolvedValueOnce({
          fields: {
            Policy: "policy",
            "X-Amz-Signature": "signature",
            key: "tenant/tmp/generated.jpeg",
          },
          url: "https://bucket.s3.local/uploads",
        })
        .mockResolvedValueOnce({
          fields: {
            Policy: "policy-svg",
            "X-Amz-Signature": "signature-svg",
            key: "tenant/tmp/vector.svg",
          },
          url: "https://bucket.s3.local/uploads",
        });
      getSignedUrlMock
        .mockResolvedValueOnce(
          "https://bucket.s3.local/uploads/tenant/tmp/generated.jpeg?X-Amz-Signature=signed",
        )
        .mockResolvedValueOnce(
          "https://bucket.s3.local/uploads/tenant/tmp/vector.svg?X-Amz-Signature=signed-svg",
        );
      const storage = FileStorageService.fromOptions({
        s3: { bucket: "uploads", rootPath: "tenant" },
        upload: {
          expiresIn: 120,
          limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }],
        },
      });

      const target = await storage.createTemporaryFileUploadUrl({
        fileSize: 512,
        mimeType: "image/jpeg",
        name: "avatar.jpeg",
      });
      await storage.createTemporaryFileUploadUrl({
        fileSize: 256,
        mimeType: "image/svg+xml",
        name: "vector.svg",
      });

      expect(target).toEqual({
        url: "https://bucket.s3.local/uploads",
        resourceUrl:
          "https://bucket.s3.local/uploads/tenant/tmp/generated.jpeg?X-Amz-Signature=signed",
        fields: [
          { name: "key", value: "tenant/tmp/generated.jpeg" },
          { name: "Policy", value: "policy" },
          { name: "X-Amz-Signature", value: "signature" },
        ],
      });
      const getCommand = getSignedUrlMock.mock.calls[0]?.[1];
      expect(getCommand).toBeInstanceOf(GetObjectCommand);
      expect(getCommand?.input).toEqual({
        Bucket: "uploads",
        Key: expect.stringMatching(
          /^tenant\/tmp\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpeg$/,
        ),
        ResponseCacheControl: "no-store",
        ResponseContentDisposition: "inline",
        ResponseContentType: "image/jpeg",
      });
      const svgCommand = getSignedUrlMock.mock.calls[1]?.[1];
      expect(svgCommand).toBeInstanceOf(GetObjectCommand);
      expect(svgCommand?.input).toMatchObject({
        ResponseCacheControl: "no-store",
        ResponseContentDisposition: "attachment",
        ResponseContentType: "image/svg+xml",
      });
    });

    it("applies DEFAULT_FILE_UPLOAD_LIMITS out of the box and evaluates custom overrides in first-match order", async () => {
      createPresignedPostMock.mockResolvedValue({
        fields: { key: "tmp/generated.pdf" },
        url: "https://bucket.s3.local/uploads",
      });
      getSignedUrlMock.mockResolvedValue(
        "https://bucket.s3.local/uploads/tmp/generated.pdf?X-Amz-Signature=1",
      );

      const defaultStorage = FileStorageService.fromOptions({
        s3: { bucket: "uploads" },
      });
      await expect(
        defaultStorage.createTemporaryFileUploadUrl({
          fileSize: 1_073_741_824,
          mimeType: "application/pdf",
          name: "guide.pdf",
        }),
      ).resolves.toMatchObject({ url: "https://bucket.s3.local/uploads" });
      expect(createPresignedPostMock.mock.calls[0]?.[1]).toMatchObject({
        Expires: 86_400,
      });
      expect(getSignedUrlMock.mock.calls[0]?.[2]).toMatchObject({
        expiresIn: 86_400,
      });
      await expect(
        defaultStorage.createTemporaryFileUploadUrl({
          fileSize: 1024,
          mimeType: "text/html",
          name: "xss.html",
        }),
      ).rejects.toThrow("The uploaded file does not meet the requirements");
      await expect(
        defaultStorage.createTemporaryFileUploadUrl({
          fileSize: 1024,
          mimeType: "image/svg+xml",
          name: "icon.svg",
        }),
      ).rejects.toThrow("The uploaded file does not meet the requirements");
      await expect(
        defaultStorage.createTemporaryFileUploadUrl({
          fileSize: 1_073_741_825,
          mimeType: "image/png",
          name: "huge.png",
        }),
      ).rejects.toThrow("The uploaded file does not meet the requirements");

      // First matching MIME rule wins even when a broader rule appears later
      const customizedStorage = FileStorageService.fromOptions({
        s3: { bucket: "uploads" },
        upload: {
          limits: [
            { fileSize: "1KB", mimeTypes: ["image/png"] },
            ...DEFAULT_FILE_UPLOAD_LIMITS,
          ],
        },
      });
      await expect(
        customizedStorage.createTemporaryFileUploadUrl({
          fileSize: 2048,
          mimeType: "image/png",
          name: "avatar.png",
        }),
      ).rejects.toThrow("The uploaded file does not meet the requirements");
      await expect(
        customizedStorage.createTemporaryFileUploadUrl({
          fileSize: 2048,
          mimeType: "image/jpeg",
          name: "avatar.jpg",
        }),
      ).resolves.toMatchObject({ url: "https://bucket.s3.local/uploads" });
    });

    it("rejects an unknown size unit instead of accepting the numeric prefix", () => {
      expect(() =>
        FileStorageService.fromOptions({
          s3: { bucket: "uploads" },
          upload: { limits: [{ mimeTypes: ["image/*"], fileSize: "5MBB" }] },
        }),
      ).toThrow("File size must be a positive byte count");
    });

    it("enforces the 1 GB boundary on upload limits and temporary upload forms", async () => {
      const limit = { mimeTypes: ["video/*"], fileSize: 1_073_741_824 };
      const s3 = { bucket: "uploads" };
      expect(() =>
        FileStorageService.fromOptions({
          s3,
          upload: { limits: [{ ...limit, fileSize: limit.fileSize + 1 }] },
        }),
      ).toThrow("1 GB");
      const { storage } = createStorage({ s3, upload: { limits: [limit] } });
      const input = {
        name: "video.mp4",
        mimeType: "video/mp4",
        fileSize: limit.fileSize,
      };
      getSignedUrlMock.mockResolvedValue(
        "https://example.com/tmp/video.mp4?signature=1",
      );
      createPresignedPostMock.mockResolvedValue({
        url: "https://example.com",
        fields: {},
      });
      await storage.createTemporaryFileUploadUrl(input);
      expect(
        createPresignedPostMock.mock.calls[0]?.[1].Conditions,
      ).toContainEqual(["content-length-range", 1, limit.fileSize]);
      await expect(
        storage.createTemporaryFileUploadUrl({
          ...input,
          fileSize: limit.fileSize + 1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(createPresignedPostMock).toHaveBeenCalledTimes(1);
    });

    it("rejects malformed temporary upload requests", async () => {
      const storage = FileStorageService.fromOptions({
        s3: { bucket: "uploads" },
      });

      await expect(
        storage.createTemporaryFileUploadUrl(null as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        storage.createTemporaryFileUploadUrl({
          fileSize: 100,
          mimeType: "image/png",
          name: "   ",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        storage.createTemporaryFileUploadUrl({
          fileSize: 0,
          mimeType: "image/png",
          name: "avatar.png",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it("validates storage and upload options in constructor", async () => {
    expect(() => FileStorageService.fromOptions({})).toThrow(
      "Storage bucket is required",
    );
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket", bucketEndpoint: true },
      }),
    ).toThrow("bucketEndpoint requires endpointUrl");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket", internalBucketEndpoint: true },
      }),
    ).toThrow("internalBucketEndpoint requires");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { expiresIn: 0 },
      }),
    ).toThrow("Storage upload expiry must be between 1 and 604800 seconds");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { timeout: 0 },
      }),
    ).toThrow("Storage upload timeout must be a positive integer");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { limits: "bad" as never },
      }),
    ).toThrow("Storage upload limits must be an array");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { limits: [{ fileSize: 0, mimeTypes: ["image/*"] }] },
      }),
    ).toThrow("File size must be a positive byte count");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { limits: [{ fileSize: 1024, mimeTypes: ["   "] }] },
      }),
    ).toThrow("Storage upload limit mimeTypes must contain non-empty patterns");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: {
          limits: [{ fileSize: 1024, mimeTypes: ["!image/svg+xml"] }],
        },
      }),
    ).toThrow("Storage upload limit mimeTypes must not use negation");
    expect(() =>
      FileStorageService.fromOptions({
        s3: { bucket: "test-bucket" },
        upload: { ssrf: { allowedHosts: [""] } },
      }),
    ).toThrow(
      "Storage SSRF allowedHosts entries must be non-empty host or IP patterns",
    );

    const storage = FileStorageService.fromOptions({
      s3: { bucket: "test-bucket" },
    });
    await expect(storage.deleteObject("/")).rejects.toThrow(
      "Storage path must not be empty",
    );
    await expect(storage.deleteObject("../private")).rejects.toThrow(
      "must not contain '..'",
    );
  });
});

type MockSend = ReturnType<
  typeof vi.fn<
    (
      command: unknown,
      options?: { abortSignal?: AbortSignal },
    ) => Promise<unknown>
  >
>;

/**
 * Returns storage fixture and its mocked file operations.
 * @param options - Configuration for this operation.
 * @returns Storage fixture and its mocked file operations.
 */
function createStorage(options: FileModuleOptions): {
  client: S3Client;
  send: MockSend;
  storage: FileStorageService;
} {
  const storage = FileStorageService.fromOptions({
    ...options,
    s3: { region: "us-east-1", ...options.s3 },
  });
  const { internalClient: client } = storageClients(storage);
  const send: MockSend = vi.fn((command: unknown) =>
    Promise.resolve(
      command instanceof HeadObjectCommand
        ? { ContentLength: 0, ETag: '"staged"' }
        : {},
    ),
  );
  client.send = send as S3Client["send"];

  return { client, send, storage };
}

/**
 * Returns public and internal S3 clients used by the storage instance.
 * @param storage - Storage service used for file operations.
 * @returns Public and internal S3 clients used by the storage instance.
 */
function storageClients(storage: FileStorageService): {
  client: S3Client;
  internalClient: S3Client;
} {
  return (
    storage as unknown as {
      fileStorageClientService: {
        client: S3Client;
        internalClient: S3Client;
      };
    }
  ).fileStorageClientService;
}

/**
 * Returns captured S3 command after verifying its type.
 * @param send - Mock that captures S3 commands.
 * @param index - Zero-based command index.
 * @param type - Type used to interpret the value.
 * @param type.prototype - Prototype of the expected command type.
 * @returns Captured S3 command after verifying its type.
 */
function commandAt<T>(
  send: MockSend,
  index: number,
  type: { prototype: T },
): T {
  const command = send.mock.calls[index]?.[0];
  expect(command).toBeInstanceOf(type);
  return command as T;
}

/**
 * Builds a fresh SigV4-shaped query string anchored at `Date.now()`.
 * @param tag - Signature suffix tag.
 * @returns Query string beginning with `?`.
 */
function freshAmzSignedQuery(tag: string): string {
  const iso = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  return `?X-Amz-Date=${iso}&X-Amz-Expires=3600&X-Amz-Signature=sig-${tag}`;
}

/**
 * Builds S3 user metadata matching a signed temporary `resourceUrl` query string.
 * @param search - Signed query string beginning with `?`.
 * @param extra - Optional user metadata entries.
 * @returns Mock S3 `HeadObjectOutput.Metadata` dictionary.
 */
function stagedTokenMetadata(
  search: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    ...extra,
    "storage-upload-token": createHash("sha256").update(search).digest("hex"),
  };
}
