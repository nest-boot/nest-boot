import type { Readable } from "node:stream";

/** Stream and metadata returned by {@link fetchExternalFile}. */
export interface FetchedExternalFile {
  /** Size-bounded readable stream of the remote file body. */
  stream: Readable;
  /** Normalized MIME type from `Content-Type` response header, when present. */
  contentType?: string;
  /** Final URL pathname after following any HTTP redirects. */
  pathname: string;
}
