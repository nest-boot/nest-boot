import type { FileDownloadOptions } from "./file-download-options.interface.js";
import type { FileEntities } from "./file-entities.interface.js";
import type { FileGraphQLOptions } from "./file-graphql-options.interface.js";
import type { FileSsrfOptions } from "./file-ssrf-options.interface.js";
import type { FileUploadOptions } from "./file-upload-options.interface.js";

/** Configuration options for the global FileModule and its S3 client. */
export interface FileModuleOptions {
  /** Long-lived access key used for S3-compatible authentication. */
  accessKeyId?: string;

  /**
   * S3 bucket used for all storage operations.
   *
   * When omitted, the module reads `STORAGE_BUCKET` from the environment.
   */
  bucket?: string;

  /**
   * Whether `endpointUrl` already identifies the configured bucket.
   * Trailing slashes in the endpoint path are normalized when enabled.
   */
  bucketEndpoint?: boolean;

  /** Configuration for JWT-signed file download links and the redirect route. */
  download?: FileDownloadOptions;

  /** Defaults to workspace File and FileReference. Supply unscoped base classes or subclasses for a custom mapping. */
  entities?: Partial<FileEntities>;

  /** External S3 endpoint used for uploads, presigned URLs, and public URLs. */
  endpointUrl?: string;

  /** Whether requests use path-style bucket addressing. */
  forcePathStyle?: boolean;

  /** GraphQL resolver configuration for temporary uploads. */
  graphql?: FileGraphQLOptions;

  /** Internal S3-compatible endpoint used for server-side object operations. */
  internalEndpointUrl?: string;

  /**
   * Whether `internalEndpointUrl` already identifies the configured bucket.
   * Defaults to `bucketEndpoint` when omitted.
   * Trailing slashes in the endpoint path are normalized when enabled.
   */
  internalBucketEndpoint?: boolean;

  /** AWS region used for signing and endpoint resolution. */
  region?: string;

  /**
   * Optional key prefix that scopes every storage path. Defaults to the bucket
   * root (`/`), represented internally by an empty prefix.
   *
   * When omitted, the module reads `STORAGE_ROOT_PATH` from the environment.
   */
  rootPath?: string;

  /** Long-lived secret access key used for S3-compatible authentication. */
  secretAccessKey?: string;

  /** SSRF protection settings applied when `uploadFileFromUrl` fetches external HTTP/HTTPS URLs. */
  ssrf?: FileSsrfOptions;

  /** Configuration for temporary file uploads, promotion paths, and the optional REST upload route. */
  upload?: FileUploadOptions;
}
