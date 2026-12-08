import { BadRequestException } from "@nestjs/common";

import type { MatchedTemporarySource } from "../interfaces/matched-temporary-source.interface.js";
import { asError } from "./as-error.util.js";
import { assertUnexpiredPresignedQuery } from "./assert-unexpired-presigned-query.util.js";
import { decodeTemporarySuffix } from "./decode-temporary-suffix.util.js";
import { hashTemporaryResourceQuery } from "./hash-temporary-resource-query.util.js";
import { raceWithAbortSignal } from "./race-with-abort-signal.util.js";

/**
 * Matches an unexpired presigned GET `resourceUrl` for managed keys under `tmp/`.
 * @param url - Candidate temporary resource URL.
 * @param abortSignal - Abort signal bound to the current operation deadline.
 * @param getTmpBaseUrls - Lazy loader returning public and internal S3 `tmp/` base URLs.
 * @returns Matched temporary key and query digest, or `undefined` for non-managed URLs.
 */
export async function matchTemporaryResourceUrl(
  url: string,
  abortSignal: AbortSignal,
  getTmpBaseUrls: () => Promise<{ clientBase: URL; internalBase?: URL }>,
): Promise<MatchedTemporarySource | undefined> {
  if (abortSignal.aborted) {
    throw asError(abortSignal.reason ?? new Error("Upload aborted."));
  }
  if (url.startsWith("/")) {
    throw new BadRequestException("Invalid file source URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException("Invalid file source URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BadRequestException("Invalid file source URL");
  }

  const { clientBase, internalBase } = await raceWithAbortSignal(
    getTmpBaseUrls(),
    abortSignal,
  );

  if (
    parsed.origin === clientBase.origin &&
    parsed.pathname.startsWith(clientBase.pathname)
  ) {
    const key = decodeTemporarySuffix(
      parsed.pathname.slice(clientBase.pathname.length),
    );
    assertUnexpiredPresignedQuery(parsed);
    return {
      key,
      queryDigest: hashTemporaryResourceQuery(parsed.search),
    };
  }

  if (
    parsed.origin === internalBase?.origin &&
    parsed.pathname.startsWith(internalBase.pathname)
  ) {
    throw new BadRequestException("Invalid or expired temporary file URL");
  }

  return undefined;
}
