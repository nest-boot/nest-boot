---
name: nodejs-streaming
description: Design, implement, refactor, and test bounded-memory Node.js Streams and Web Streams pipelines in Node.js 24+ services, NestJS/Nest Boot apps, CLIs, and background workers. Use when handling large uploads/downloads, HTTP proxy streams, S3 multipart transfers, fetch duplex requests/responses, archive compression/decompression, subprocess stdio, AI SSE/UI streams, backpressure, retries, byte caps, deadlines, AbortSignal propagation, or diagnosing pseudo-streaming OOM regressions.
---

# Bounded Node.js and Web streams

## Choose the transfer path

In Nest Boot, prefer [direct S3 staging](../nest-boot-file/SKILL.md) for browser uploads. Send generated streams to the scoped file service. For [chat responses](../nest-boot-mastra/SKILL.md), propagate cancellation and disable proxy buffering.

Use `pipeline()` from `node:stream/promises` for a single pass. For seeking or retries, stage to [owned temporary storage](../nest-boot-temporary-directory/SKILL.md) or use a replayable source. Open a fresh stream for each attempt. Native streaming `fetch` requests require `duplex: "half"`.

## Bound the work

1. Set input and output byte limits, a deadline and concurrency. Budget per-transfer memory for stream buffers, parser state and `partSize * queueSize` for multipart uploads. Multiply by active transfers.
2. Check `Content-Length` early and count actual bytes in a transform. Bound individual records before parsing. Limit compressed input, expanded bytes, archive entries and expansion ratio separately.
3. Keep backpressure through the final sink. Bound any whole-body read or log capture. Cancel or drain unread response bodies on errors and early returns.
4. Combine premature response closure and a deadline with `AbortSignal.any`. Pass the signal to fetch, pipeline, S3 and child processes. Ignore unused stdio, cap captured output and terminate children on overflow.
5. Test slow chunked senders, boundary overflows, disconnects and retries. Check `arrayBuffers` and `external` memory after repeated transfers.

## References

- [Bounded Stream Patterns, Retries, S3 & Memory Regression Testing](references/stream-safety.md)
