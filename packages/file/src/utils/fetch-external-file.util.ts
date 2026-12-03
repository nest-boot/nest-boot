import { Transform } from "node:stream";

import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";

import { MAX_FILE_SIZE } from "../file-upload-limits.constants.js";
import type { FetchExternalFileOptions } from "../interfaces/fetch-external-file-options.interface.js";
import type { FetchedExternalFile } from "../interfaces/fetched-external-file.interface.js";
import { compileSsrfPolicy } from "./compile-ssrf-policy.util.js";
import { createBoundedStream } from "./create-bounded-stream.util.js";
import { defaultHostLookup } from "./default-host-lookup.util.js";
import { isCompiledSsrfPolicy } from "./is-compiled-ssrf-policy.util.js";
import { linkedAbortController } from "./linked-abort-controller.util.js";
import { maxEncodedWireBytes } from "./max-encoded-wire-bytes.util.js";
import { parseExternalHttpUrl } from "./parse-external-http-url.util.js";
import { resolveContentDecoder } from "./resolve-content-decoder.util.js";
import { resolveTargetAddress } from "./resolve-target-address.util.js";
import { sendPinnedGetRequest } from "./send-pinned-get-request.util.js";

const DEFAULT_TIMEOUT_MS = 30_000;

const MAX_REDIRECTS = 5;

/**
 * Downloads an external HTTP/HTTPS file stream with SSRF protection, redirect validation, and byte-size enforcement.
 * @param rawUrl - External HTTP or HTTPS URL to fetch.
 * @param options - Size limit, timeout, abort signal, SSRF policy, and optional DNS lookup override.
 * @returns Size-bounded readable stream, normalized content type, and final URL pathname.
 */
export async function fetchExternalFile(
  rawUrl: string,
  options: FetchExternalFileOptions = {},
): Promise<FetchedExternalFile> {
  const maxFileSize = options.maxFileSize ?? MAX_FILE_SIZE;
  const timeoutMs = options.timeout ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isSafeInteger(maxFileSize) || maxFileSize < 1) {
    throw new BadRequestException(
      "External file maxFileSize must be a positive integer",
    );
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new BadRequestException(
      "External file timeout must be a positive integer",
    );
  }

  const lookupFn = options.lookupFn ?? defaultHostLookup;
  const ssrfPolicy = isCompiledSsrfPolicy(options.ssrf)
    ? options.ssrf
    : compileSsrfPolicy(options.ssrf);
  let currentUrl = parseExternalHttpUrl(rawUrl);

  const deadline = Date.now() + timeoutMs;
  const timeoutError = new ServiceUnavailableException(
    "External file request timed out",
  );
  const { controller, dispose } = linkedAbortController(
    options.signal,
    timeoutMs,
    timeoutError,
  );
  const effectiveSignal = controller.signal;

  try {
    for (
      let redirectCount = 0;
      redirectCount <= MAX_REDIRECTS;
      redirectCount += 1
    ) {
      const pinned = await resolveTargetAddress(
        currentUrl.hostname,
        lookupFn,
        ssrfPolicy,
        effectiveSignal,
        timeoutError,
      );
      const remainingMs = Math.max(1, deadline - Date.now());
      const response = await sendPinnedGetRequest(
        currentUrl,
        pinned,
        remainingMs,
        effectiveSignal,
        timeoutError,
      );
      const statusCode = response.statusCode ?? 0;

      if (
        statusCode === 301 ||
        statusCode === 302 ||
        statusCode === 303 ||
        statusCode === 307 ||
        statusCode === 308
      ) {
        response.destroy();
        const location = response.headers.location;
        if (!location || redirectCount === MAX_REDIRECTS) {
          throw new BadRequestException(
            "External file URL exceeded allowed redirects",
          );
        }
        currentUrl = parseExternalHttpUrl(location, currentUrl);
        continue;
      }

      if (
        statusCode < 200 ||
        statusCode >= 300 ||
        statusCode === 206 ||
        response.headers["content-range"] !== undefined
      ) {
        response.destroy();
        if (statusCode === 408 || statusCode === 429 || statusCode >= 500) {
          throw new ServiceUnavailableException(
            "External file source temporarily unavailable",
          );
        }
        throw new BadRequestException(
          `External file request failed with HTTP ${String(statusCode)}`,
        );
      }

      const rawContentType = response.headers["content-type"];
      const normalizedContentType = rawContentType
        ?.split(";", 1)[0]
        ?.trim()
        .toLowerCase();

      let decoder: Transform | undefined;
      try {
        decoder = resolveContentDecoder(response.headers["content-encoding"]);
      } catch (error) {
        response.destroy();
        throw error;
      }

      let effectiveMaxFileSize = maxFileSize;
      if (options.resolveMaxFileSize) {
        try {
          effectiveMaxFileSize = options.resolveMaxFileSize({
            contentType: normalizedContentType,
            pathname: currentUrl.pathname,
          });
        } catch (error) {
          decoder?.destroy();
          response.destroy();
          throw error;
        }
        if (
          !Number.isSafeInteger(effectiveMaxFileSize) ||
          effectiveMaxFileSize < 1
        ) {
          decoder?.destroy();
          response.destroy();
          throw new BadRequestException(
            "External file maxFileSize must be a positive integer",
          );
        }
      }

      const declaredLength = response.headers["content-length"];
      const maxWireBytes =
        decoder === undefined
          ? effectiveMaxFileSize
          : maxEncodedWireBytes(effectiveMaxFileSize);
      if (declaredLength !== undefined) {
        const parsedLength = Number(declaredLength);
        if (Number.isFinite(parsedLength) && parsedLength > maxWireBytes) {
          decoder?.destroy();
          response.destroy();
          throw new BadRequestException("External file exceeds maximum size");
        }
      }

      return {
        stream: createBoundedStream(
          response,
          decoder,
          effectiveMaxFileSize,
          effectiveSignal,
          timeoutError,
          dispose,
        ),
        ...(normalizedContentType
          ? { contentType: normalizedContentType }
          : {}),
        pathname: currentUrl.pathname,
      };
    }

    /* v8 ignore next -- loop returns or throws on MAX_REDIRECTS */
    throw new BadRequestException(
      "External file URL exceeded allowed redirects",
    );
  } catch (error) {
    dispose();
    throw error;
  }
}
