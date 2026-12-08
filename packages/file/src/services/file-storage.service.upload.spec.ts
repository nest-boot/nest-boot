import { createHash } from "node:crypto";
import { PassThrough, Readable } from "node:stream";

import {
  AbortMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { BadRequestException } from "@nestjs/common";

import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "../types/file-data.type.js";
import { fetchExternalFile } from "../utils/fetch-external-file.util.js";
import { FileStorageService } from "./file-storage.service.js";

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

const fetchExternalFileMock = vi.mocked(fetchExternalFile);

const UUID_A = "550e8400-e29b-41d4-a716-446655440000";
const UUID_B = "019b7cd3-9dad-71d1-80b4-00c04fd430c8";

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

describe("FileStorageService uploads", () => {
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

  describe("staging and promoting managed files", () => {
    it("stops oversized server buffers and streams during staging", async () => {
      const { storage, send } = createStorage({
        s3: { bucket: "uploads" },
        upload: { limits: [{ mimeTypes: ["text/plain"], fileSize: 4 }] },
      });
      for (const data of [
        Buffer.from("12345"),
        Readable.from(["é", "é", "x"]),
      ]) {
        await expect(
          copyServerFile(storage, data, { contentType: "text/plain" }),
        ).rejects.toThrow("File exceeds maximum size");
      }
      expect(send).not.toHaveBeenCalled();
      await expect(
        copyServerFile(storage, Readable.from(["é", "é"]), {
          contentType: "text/plain",
        }),
      ).resolves.toMatch(/\.txt$/);
    });

    it("promotes verified UUIDv4 temporary S3 URLs onto fresh keys and preserves headers", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-31T12:00:00.000Z"));
      const { send, storage } = createStorage({
        s3: {
          bucket: "uploads",
          endpointUrl: "http://s3.local:9000",
          forcePathStyle: true,
          rootPath: "tenant(archive)",
        },
      });

      const signedSearch =
        "?X-Amz-Date=20260131T115500Z&X-Amz-Expires=600&X-Amz-Signature=sig-1";
      const sourceHead = {
        CacheControl: "private, max-age=60",
        ContentDisposition: 'attachment; filename="report.jpeg"',
        ContentEncoding: "gzip",
        ContentLanguage: "en-US",
        ContentLength: 64,
        ContentType: "image/jpeg",
        ETag: '"etag-photo"',
        Metadata: stagedTokenMetadata(signedSearch, { origin: "staged" }),
      };
      send
        .mockResolvedValueOnce(sourceHead)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(sourceHead)
        .mockResolvedValueOnce({});

      const tempResourceUrl = `http://s3.local:9000/uploads/tenant%28archive%29/tmp/${UUID_A}.jpeg${signedSearch}`;
      const firstKey = await copyFromUrl(storage, tempResourceUrl);
      const secondKey = await copyFromUrl(storage, tempResourceUrl);

      expect(firstKey).toMatch(/^files\/2026\/01\/31\/[0-9a-f-]{36}\.jpeg$/);
      expect(firstKey).not.toBe(`files/2026/01/31/${UUID_A}.jpeg`);
      expect(secondKey).toMatch(/^files\/2026\/01\/31\/[0-9a-f-]{36}\.jpeg$/);
      expect(secondKey).not.toBe(firstKey);

      expect(fetchExternalFileMock).not.toHaveBeenCalled();
      expect(commandAt(send, 1, CopyObjectCommand).input).toEqual({
        Bucket: "uploads",
        CacheControl: "private, max-age=60",
        ContentDisposition: 'attachment; filename="report.jpeg"',
        ContentEncoding: "gzip",
        ContentLanguage: "en-US",
        ContentType: "image/jpeg",
        CopySource: `uploads/tenant%28archive%29/tmp/${UUID_A}.jpeg`,
        CopySourceIfMatch: '"etag-photo"',
        Key: `tenant(archive)/${firstKey}`,
        Metadata: { origin: "staged" },
        MetadataDirective: "REPLACE",
      });
      expect(commandAt(send, 3, CopyObjectCommand).input.Key).toBe(
        `tenant(archive)/${secondKey}`,
      );

      // Forces attachment disposition when promoting active content (such as SVG under custom limits)
      // and matches SDK endpoints configured via AWS_ENDPOINT_URL_S3 across STS credential rotations
      vi.stubEnv("AWS_ENDPOINT_URL_S3", "http://10.0.0.5:9000");
      const envS3Storage = createStorage({
        s3: { bucket: "uploads", forcePathStyle: true },
        upload: { limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }] },
      });
      envS3Storage.send
        .mockResolvedValueOnce({
          ContentLength: 32,
          ContentType: "image/svg+xml",
          ETag: '"svg"',
          Metadata: stagedTokenMetadata(signedSearch),
        })
        .mockResolvedValueOnce({});
      const svgKey = await copyFromUrl(
        envS3Storage.storage,
        `http://10.0.0.5:9000/uploads/tmp/${UUID_B}.svg${signedSearch}`,
      );
      expect(svgKey).toMatch(/^files\/2026\/01\/31\/[0-9a-f-]{36}\.svg$/);
      expect(
        commandAt(envS3Storage.send, 1, CopyObjectCommand).input
          .ContentDisposition,
      ).toBe("attachment");
    });

    it("stages external URL streams in tmp before copying them to permanent storage", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-31T12:00:00.000Z"));
      const { send, storage } = createStorage({
        s3: { bucket: "uploads", rootPath: "tenant" },
        upload: {
          limits: [
            {
              fileSize: 1024,
              mimeTypes: [
                "image/*",
                "application/pdf",
                "application/octet-stream",
              ],
            },
          ],
          ssrf: { allowedHosts: ["*.corp.internal"] },
          timeout: 15_000,
        },
      });

      const avatarStream = new PassThrough();
      avatarStream.write(Buffer.alloc(0));
      avatarStream.end(Buffer.from("avatar-bytes"));

      fetchExternalFileMock
        .mockResolvedValueOnce({
          contentType: "image/jpeg",
          pathname: "/u/12345",
          stream: avatarStream,
        })
        .mockResolvedValueOnce({
          contentType: "application/octet-stream",
          pathname: "/downloads/archive.pdf",
          stream: Readable.from([Buffer.from("pdf-bytes")]),
        })
        .mockResolvedValueOnce({
          pathname: "/opaque/blob",
          stream: Readable.from(["raw-bytes"]),
        });

      const avatarKey = await copyFromUrl(
        storage,
        "https://avatars.example.com/u/12345",
      );
      const pdfKey = await copyFromUrl(
        storage,
        "https://cdn.example.com/downloads/archive.pdf",
      );
      const binKey = await copyFromUrl(
        storage,
        "https://cdn.example.com/opaque/blob",
      );

      expect(avatarKey).toMatch(/^files\/2026\/01\/31\/[^/]+\.jpe?g$/);
      expect(pdfKey).toMatch(/^files\/2026\/01\/31\/[^/]+\.pdf$/);
      expect(binKey).toMatch(/^files\/2026\/01\/31\/[^/]+\.bin$/);
      expect(fetchExternalFileMock).toHaveBeenCalledWith(
        "https://avatars.example.com/u/12345",
        expect.objectContaining({
          ssrf: expect.objectContaining({ enabled: true }),
          timeout: expect.any(Number) as number,
        }),
      );
      const stagedKey = commandAt(send, 0, PutObjectCommand).input.Key;
      expect(commandAt(send, 2, CopyObjectCommand).input).toMatchObject({
        CopySource: `uploads/${String(stagedKey)}`,
        Key: `tenant/${avatarKey}`,
      });
      expect(commandAt(send, 0, PutObjectCommand).input).toMatchObject({
        Body: Buffer.from("avatar-bytes"),
        Bucket: "uploads",
        ContentType: "image/jpeg",
        Key: expect.stringMatching(/^tenant\/tmp\/.+\.jpe?g$/),
      });
    });

    it("rejects invalid URLs, disallowed MIME types, empty streams, and stream errors without uploading", async () => {
      const { send, storage } = createStorage({
        s3: {
          bucket: "uploads",
          endpointUrl: "http://s3.local:9000",
          forcePathStyle: true,
        },
      });

      for (const invalidUrl of [
        "",
        "not a url",
        "ftp://example.com/a.png",
        "/other-bucket/tmp/a.png",
        `/uploads/tmp/${UUID_A}.png`,
        `http://s3.local:9000/uploads/tmp/${UUID_A}.png`,
        "http://s3.local:9000/uploads/tmp/predictable.png?X-Amz-Signature=1",
        `http://s3.local:9000/uploads/tmp/${UUID_A}.png?X-Amz-Date=20200101T000000Z&X-Amz-Expires=60&X-Amz-Signature=1`,
        `http://s3.local:9000/uploads/tmp/${UUID_A}.png?X-Amz-Date=bad&X-Amz-Expires=60&X-Amz-Signature=1`,
        "http://s3.local:9000/uploads/tmp/",
        `http://s3.local:9000/uploads/tmp/nested/${UUID_A}.png?X-Amz-Signature=1`,
        "http://s3.local:9000/uploads/tmp/%E0%A4%A?X-Amz-Signature=1",
        "http://s3.local:9000/uploads/tmp/a%2Fb.png?X-Amz-Signature=1",
        "http://s3.local:9000/uploads/tmp/a%5Cb.png?X-Amz-Signature=1",
      ]) {
        await expect(copyFromUrl(storage, invalidUrl)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }

      // Rejects missing S3 tmp object, tampered query signature, or smuggled unsigned query parameter
      const validSignedQuery = freshAmzSignedQuery("original");
      send
        .mockRejectedValueOnce(
          Object.assign(new Error("missing"), { name: "NotFound" }),
        )
        .mockResolvedValueOnce({
          ContentLength: 32,
          ContentType: "image/png",
          Metadata: stagedTokenMetadata(validSignedQuery),
        })
        .mockResolvedValueOnce({
          ContentLength: 32,
          ContentType: "image/png",
          Metadata: stagedTokenMetadata(validSignedQuery),
        });
      await expect(
        copyFromUrl(
          storage,
          `http://s3.local:9000/uploads/tmp/${UUID_A}.png${validSignedQuery}`,
        ),
      ).rejects.toThrow("Temporary file not found");
      await expect(
        copyFromUrl(
          storage,
          `http://s3.local:9000/uploads/tmp/${UUID_A}.png${validSignedQuery.replace("sig-original", "sig-tampered")}`,
        ),
      ).rejects.toThrow("Invalid or expired temporary file URL");
      await expect(
        copyFromUrl(
          storage,
          `http://s3.local:9000/uploads/tmp/${UUID_A}.png${validSignedQuery}&extra=1`,
        ),
      ).rejects.toThrow("Invalid or expired temporary file URL");
      send.mockClear();

      // Default upload.limits rejects active HTML and opaque binaries during import
      fetchExternalFileMock.mockResolvedValueOnce({
        contentType: "text/html",
        pathname: "/page.html",
        stream: Readable.from([Buffer.from("<script>")]),
      });
      await expect(
        copyFromUrl(storage, "https://cdn.example.com/page.html"),
      ).rejects.toThrow("The remote file does not meet the requirements");

      fetchExternalFileMock.mockResolvedValueOnce({
        contentType: "image/png",
        pathname: "/empty.png",
        stream: Readable.from([]),
      });
      await expect(
        copyFromUrl(storage, "https://cdn.example.com/empty.png"),
      ).rejects.toThrow("External file must not be empty");

      const closedStream = new PassThrough();
      setImmediate(() => {
        closedStream.destroy();
      });
      fetchExternalFileMock.mockResolvedValueOnce({
        contentType: "image/png",
        pathname: "/aborted.png",
        stream: closedStream,
      });
      await expect(
        copyFromUrl(storage, "https://cdn.example.com/aborted.png"),
      ).rejects.toThrow("External file download aborted");

      const errorStream = new PassThrough();
      setImmediate(() => {
        errorStream.destroy(
          new BadRequestException("External file exceeds maximum size"),
        );
      });
      fetchExternalFileMock.mockResolvedValueOnce({
        contentType: "image/png",
        pathname: "/oversized.png",
        stream: errorStream,
      });
      await expect(
        copyFromUrl(storage, "https://cdn.example.com/oversized.png"),
      ).rejects.toThrow("External file exceeds maximum size");

      // Stream error emitted synchronously during handoff after first chunk is peeked must reject cleanly without unhandled error
      const handoffStream = new PassThrough();
      handoffStream.write(Buffer.from("head"));
      handoffStream.on("removeListener", (event) => {
        if (event === "readable" && !handoffStream.destroyed) {
          handoffStream.destroy(
            new BadRequestException("External file exceeds maximum size"),
          );
        }
      });
      fetchExternalFileMock.mockResolvedValueOnce({
        contentType: "image/png",
        pathname: "/handoff-oversized.png",
        stream: handoffStream,
      });
      await expect(
        copyFromUrl(storage, "https://cdn.example.com/handoff-oversized.png"),
      ).rejects.toThrow("External file exceeds maximum size");

      expect(send).not.toHaveBeenCalled();
    });

    it("uploads server-side temporary files into tmp/ and permanent files into files/YYYY/MM/DD/", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-31T12:00:00.000Z"));
      const { send, storage } = createStorage({
        s3: { bucket: "uploads", rootPath: "tenant" },
        upload: { limits: [{ mimeTypes: ["*/*"], fileSize: 1024 }] },
      });

      const tempKey = await copyServerFile(storage, "hello", {
        contentType: "image/png",
        Metadata: { source: "test" },
      });
      const fallbackKey = await copyServerFile(storage, "bytes", {
        contentType: "unknown/unknown",
      });
      const documentKey = await copyServerFile(
        storage,
        Readable.from([Buffer.from("doc")]),
        {
          contentType: "application/octet-stream",
          extension: ".pdf",
        },
      );

      expect(tempKey).toMatch(
        /^files\/2026\/01\/31\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$/,
      );
      expect(fallbackKey).toMatch(/^files\/2026\/01\/31\/[^/]+\.bin$/);
      expect(documentKey).toMatch(/^files\/2026\/01\/31\/[^/]+\.pdf$/);
      expect(commandAt(send, 0, PutObjectCommand).input).toMatchObject({
        Bucket: "uploads",
        Key: expect.stringMatching(/^tenant\/tmp\/.+\.png$/),
        ContentType: "image/png",
        Metadata: { source: "test" },
      });

      await expect(
        copyServerFile(storage, "bad", { contentType: "   " }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        copyServerFile(storage, "bad", {
          contentType: "text/plain",
          extension: "nested/ext",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("enforces upload timeouts and cancellation for streams and URL imports", async () => {
      vi.useFakeTimers();
      const { send, storage } = createStorage({
        s3: {
          bucket: "uploads",
          endpointUrl: "http://s3.local:9000",
          forcePathStyle: true,
        },
        upload: { timeout: 1_000 },
      });

      await expect(
        copyServerFile(storage, "data", {
          contentType: "text/plain",
          timeout: 0,
        }),
      ).rejects.toThrow("Storage upload timeout must be a positive integer");
      await expect(
        copyServerFile(storage, "data", {
          contentType: "text/plain",
          timeout: -10,
        }),
      ).rejects.toThrow("Storage upload timeout must be a positive integer");

      const preAborted = new AbortController();
      preAborted.abort(new Error("Caller cancelled"));
      const unattachedReadable = new PassThrough();
      await expect(
        copyServerFile(storage, unattachedReadable, {
          contentType: "text/plain",
          signal: preAborted.signal,
        }),
      ).rejects.toThrow("Caller cancelled");
      expect(unattachedReadable.destroyed).toBe(true);

      send.mockImplementation(
        (command: unknown, requestOptions?: { abortSignal?: AbortSignal }) => {
          const abortSignal = requestOptions?.abortSignal;
          if (!abortSignal) {
            return Promise.resolve(
              command instanceof HeadObjectCommand
                ? { VersionId: "uncertain-v1" }
                : {},
            );
          }
          return new Promise((_resolve, reject) => {
            if (abortSignal.aborted) {
              reject(
                abortSignal.reason instanceof Error
                  ? abortSignal.reason
                  : new Error("Aborted"),
              );
              return;
            }
            abortSignal.addEventListener(
              "abort",
              () => {
                reject(new Error("AbortError"));
              },
              { once: true },
            );
          });
        },
      );

      const uploadAssertion = expect(
        copyServerFile(storage, "slow", { contentType: "text/plain" }),
      ).rejects.toThrow("Storage upload timed out after 1000ms");
      await vi.advanceTimersByTimeAsync(1_000);
      await uploadAssertion;

      // Stalled Readable source is destroyed when upload timeout expires
      const stalledSource = new PassThrough();
      stalledSource.write(Buffer.from("partial"));
      const stalledAssertion = expect(
        copyServerFile(storage, stalledSource, {
          contentType: "text/plain",
          timeout: 250,
        }),
      ).rejects.toThrow("Storage upload timed out after 250ms");
      await vi.advanceTimersByTimeAsync(250);
      await stalledAssertion;
      expect(stalledSource.destroyed).toBe(true);

      const validTimeoutQuery = freshAmzSignedQuery("timeout");
      const copyAssertion = expect(
        copyFromUrl(
          storage,
          `http://s3.local:9000/uploads/tmp/${UUID_A}.png${validTimeoutQuery}`,
        ),
      ).rejects.toThrow("Storage upload timed out after 1000ms");
      await vi.advanceTimersByTimeAsync(1_000);
      await copyAssertion;

      // Late CreateMultipartUpload finishing during cancellation is aborted cleanly
      let resolveLateCreateMpu:
        | ((value: { UploadId: string }) => void)
        | undefined;
      send.mockImplementation((command: unknown) => {
        if (command instanceof CreateMultipartUploadCommand) {
          return new Promise((resolve) => {
            resolveLateCreateMpu = resolve;
          });
        }
        return Promise.resolve({});
      });

      const multiPartBody = Buffer.alloc(6 * 1024 * 1024, 1);
      const lateMpuAssertion = expect(
        copyServerFile(storage, multiPartBody, {
          contentType: "text/plain",
          timeout: 100,
        }),
      ).rejects.toThrow("Storage upload timed out after 100ms");
      await vi.advanceTimersByTimeAsync(100);
      await lateMpuAssertion;
      resolveLateCreateMpu?.({ UploadId: "orphaned-upload-id" });
      await Promise.resolve();
      expect(
        send.mock.calls.some(
          ([cmd]) => cmd instanceof AbortMultipartUploadCommand,
        ),
      ).toBe(true);

      // Enforces deadline even when S3 credential resolution hangs without observing abortSignal
      send.mockImplementation(() => new Promise<never>(() => undefined));
      const stalledCredAssertion = expect(
        copyFromUrl(
          storage,
          `http://s3.local:9000/uploads/tmp/${UUID_A}.png${validTimeoutQuery}`,
        ),
      ).rejects.toThrow("Storage upload timed out after 1000ms");
      await vi.advanceTimersByTimeAsync(1_000);
      await stalledCredAssertion;
    });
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
