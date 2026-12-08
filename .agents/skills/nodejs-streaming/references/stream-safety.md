# Bounded Stream Patterns, Retries, S3 & Memory Regression Testing

## 1. Byte-Bounded `Transform` & `pipeline()` to Disk or Sink

Never trust `Content-Length` alone. Reject oversized headers early, then enforce exact byte accounting inside `pipeline()`:

```ts
import { createWriteStream } from "node:fs";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

export class PayloadTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`Stream exceeded limit of ${maxBytes} bytes`);
  }
}

export function createByteLimitTransform(maxBytes: number): Transform {
  let received = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.byteLength;
      if (received > maxBytes) {
        callback(new PayloadTooLargeError(maxBytes));
        return;
      }
      callback(null, chunk);
    },
  });
}

export async function writeBoundedStreamToFile(
  source: NodeJS.ReadableStream,
  destinationPath: string,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<void> {
  await pipeline(
    source,
    createByteLimitTransform(maxBytes),
    createWriteStream(destinationPath, { flags: "wx" }),
    { signal },
  );
}
```

## 2. Bounded `fetch` Requests & Responses

- Always pass an `AbortSignal` (`AbortSignal.any([callerSignal, AbortSignal.timeout(30_000)])`).
- On non-2xx responses where the body is not needed, cancel `await response.body?.cancel()` immediately so undici releases socket buffers.
- When sending a streaming request body with Node `fetch`, pass `duplex: "half"` and recreate the source stream on every serial retry:

```ts
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

export async function uploadStagedFileWithRetry(
  url: string,
  filePath: string,
  maxAttempts = 3,
  parentSignal?: AbortSignal,
): Promise<void> {
  const { size } = await stat(filePath);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const signal = parentSignal
      ? AbortSignal.any([parentSignal, AbortSignal.timeout(60_000)])
      : AbortSignal.timeout(60_000);
    const bodyStream = Readable.toWeb(createReadStream(filePath));

    const response = await fetch(url, {
      method: "PUT",
      headers: { "content-length": String(size) },
      body: bodyStream,
      duplex: "half",
      signal,
    } as RequestInit);

    if (response.ok) {
      await response.body?.cancel();
      return;
    }
    await response.body?.cancel();
    if (response.status < 500 && response.status !== 429) {
      throw new Error(`Upload rejected with HTTP ${response.status}`);
    }
    if (attempt === maxAttempts) {
      throw new Error(`Upload failed after ${maxAttempts} attempts`);
    }
  }
}
```

## 3. NestJS HTTP Streaming & Disconnect Propagation

In Express 5 / NestJS 12 controllers that stream responses (such as CSV/NDJSON exports or AI UI streams), tie an `AbortController` to `res.once("close")` and guard against normal completion (`!res.writableEnded`):

```ts
import type { Response } from "express";

const disconnect = new AbortController();
res.once("close", () => {
  if (!res.writableEnded) {
    disconnect.abort();
  }
});
const signal = AbortSignal.any([
  disconnect.signal,
  AbortSignal.timeout(60_000),
]);
```

## 4. S3 Multipart Concurrency Budget

When streaming unknown-length data to S3 via `@aws-sdk/lib-storage` `Upload`, each concurrent upload buffers up to `partSize * queueSize` bytes in RAM (default `5 MiB * 4 = 20 MiB`). At worker concurrency `20`, that is `400 MiB` of native buffers before counting V8 heap. Set explicit `partSize`, `queueSize`, and `leavePartsOnError: false`, and bound concurrent uploads accordingly.

## 5. Testing Stream Safety

Cover these deterministic assertions in Vitest:

- **Cross-chunk overflow**: Emit three `64 KiB` chunks against a `128 KiB` cap without a `Content-Length` header and assert the producer is destroyed immediately on chunk 3.
- **Disconnect propagation**: Destroy the client request/socket mid-stream and assert upstream `Readable` / DB cursor / subprocess terminates promptly.
- **Retry re-instantiation**: Fail attempt 1 halfway through reading a staged file and assert attempt 2 transmits byte `0..N` intact rather than an empty or truncated stream.
