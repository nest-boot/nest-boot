---
name: nodejs-streaming
description: Design, implement, refactor, and test bounded-memory Node.js Streams and Web Streams pipelines in Node.js 24+ services, NestJS/Nest Boot apps, CLIs, and background workers. Use when handling large uploads/downloads, HTTP proxy streams, S3 multipart transfers, fetch duplex requests/responses, archive compression/decompression, subprocess stdio, AI SSE/UI streams, backpressure, retries, byte caps, deadlines, AbortSignal propagation, or diagnosing pseudo-streaming OOM regressions.
---

# Bounded-Memory Node.js & Web Streams Engineering

Streaming APIs enable chunked transfer, not automatic memory safety. Design every high-volume Node.js (`>=24.21.0`) data path with explicit byte caps, end-to-end backpressure, non-reusable retry sources, deadlines, `AbortSignal` cancellation, and concurrency budgets.

## Nest Boot v8 Architectural First Check

Before writing custom file upload/download stream endpoints in a Nest Boot application, check whether `@nest-boot/file` already owns the flow:

- **Browser / client file uploads**: Prefer `@nest-boot/file`'s `createTemporaryFileUploads` direct-to-S3 presigned multipart POST (`tmp/` staging -> `createWorkspaceFile` / `createUserFile`) so multi-megabyte payloads never traverse NestJS memory or disk.
- **Server-generated streams & remote URL imports**: Use `workspaceFileService.uploadWorkspaceFile(workspace, { filename, contentType, data: readable })` (`userFileService.uploadUserFile`) or SSRF-protected `importWorkspaceFile({ originalSource })`.
- **Scratch disk staging**: When seekable or multi-pass local staging is required, allocate directories via `@nest-boot/temporary-directory` (`nest-boot-temporary-directory`) at the outer `RequestContext` boundary and await all stream consumers before returning.
- **AI chat streaming**: When streaming `@nest-boot/mastra` + AI SDK responses (`pipeUIMessageStreamToResponse`), wire an `AbortController` to `res.once("close", ...)` combined with `AbortSignal.timeout(...)` and set `X-Accel-Buffering: no`.

## Development Workflow

1. **Define the data contract up front.** Specify maximum allowed input and output bytes, whether random access or retries are needed, total wall-clock deadline, max concurrent transfers, final sink, and cleanup owner.
2. **Choose direct `pipeline()` vs staged file.** Use single-pass `pipeline()` from `node:stream/promises` for sequential one-shot transfers; stage to an owned temporary file first whenever retries, seeking, or multiple passes are required, opening a fresh `createReadStream()` per attempt.
3. **Enforce runtime byte limits inside the stream.** Pre-check `Content-Length` headers for fast rejection, **and** count actual bytes in a `Transform` pass-through so chunked or dishonest senders abort immediately on overflow.
4. **Propagate cancellation and errors end to end.** Combine client disconnect (`req`/`res` `close` before `writableEnded`) with `AbortSignal.timeout(ms)` via `AbortSignal.any([...])` and pass `{ signal }` into `pipeline()`, `fetch()`, S3 SDK calls, and child processes. Always cancel/drain unread `fetch` `Response.body` streams on non-2xx or early exit.
5. **Budget total memory across concurrency.** Multiply `(stream highWaterMark + S3 multipart partSize * queueSize + parser buffers)` by `(worker or HTTP concurrency)` and cap concurrency (`p-limit` / BullMQ `concurrency`) so worst-case simultaneous transfers stay within container RSS limits.
6. **Verify with adversarial stream tests.** Test slow chunked producers without `Content-Length`, multi-chunk boundary overflows, mid-stream client disconnects, non-reused streams across retries, and post-request `arrayBuffers` / `external` memory recovery.

## Core Rules

- **Never accumulate chunks into unbounded arrays** (`chunks.push(chunk)` on `"data"`), call `res.arrayBuffer()` / `res.text()` / `res.json()` on untrusted large responses without a byte-bounded reader first, or log/JSON-serialize entire payloads downstream.
- **Native `fetch` streaming requests** require `duplex: "half"` and a fresh stream factory on every serial retry—never reuse a partially consumed or errored `Readable` / `ReadableStream`.
- **Decompression (`zlib`, tar/zip)**: Enforce separate limits on compressed input bytes, decompressed output bytes, entry count, and expansion ratio to block zip/gzip bombs.
- **Child processes (`child_process.spawn`)**: Set unused stdio pipes to `"ignore"`, cap captured stdout/stderr bytes, and kill the subprocess on byte overflow or deadline expiry.

## References

- [Bounded Stream Patterns, Retries, S3 & Memory Regression Testing](references/stream-safety.md) — Concrete TypeScript implementations for byte-limiting transforms, bounded `fetch` readers, disconnect-aware NestJS controllers, S3 `@aws-sdk/lib-storage` tuning, and Vitest memory assertions.
