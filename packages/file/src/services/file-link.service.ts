import { JwtService } from "@nest-boot/jwt";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  RequestMethod,
  UnauthorizedException,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";

import {
  DEFAULT_FILE_PATH,
  DEFAULT_FILE_URL_EXPIRES_IN,
  FILE_REDIRECT_PATH,
  MISSING_FILE_DOWNLOAD_SEGMENT,
  MODULE_OPTIONS_TOKEN,
} from "../file.constants.js";
import type { FileDownloadUrlOptions } from "../interfaces/file-download-url-options.interface.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { FileRedirectOptions } from "../interfaces/file-redirect-options.interface.js";
import { encodeStoragePath } from "../utils/encode-storage-path.util.js";
import { getFilePreviewHeaders } from "../utils/get-file-preview-headers.util.js";
import { isPermanentFileKey } from "../utils/is-permanent-file-key.util.js";
import { isTemporaryFileKey } from "../utils/is-temporary-file-key.util.js";
import { isValidLifetimeSeconds } from "../utils/is-valid-lifetime-seconds.util.js";
import { isValidPathSegment } from "../utils/is-valid-path-segment.util.js";
import { FileStorageService } from "./file-storage.service.js";

const DOWNLOAD_JWT_SCOPE = {
  type: "file-download+jwt",
  audience: "file-download",
} as const;

/** Formats, signs and verifies application file links. */
@Injectable()
export class FileLinkService {
  private readonly downloadBasePath: string;
  private readonly downloadExpiresIn: number;
  private readonly redirectOptions: FileRedirectOptions;
  private readonly downloadOrigin: string;

  constructor(
    private readonly fileStorageService: FileStorageService,
    @Inject(JwtService)
    private readonly jwtService: Pick<JwtService, "sign" | "verify">,
    @Inject(MODULE_OPTIONS_TOKEN) options: FileModuleOptions,
    @Optional()
    private readonly applicationConfig?: ApplicationConfig,
    @Optional()
    @Inject(FILE_REDIRECT_PATH)
    private readonly downloadPath?: string,
  ) {
    this.redirectOptions = options.redirect ?? {};
    const base =
      this.downloadPath && this.redirectOptions.baseURL
        ? new URL(this.redirectOptions.baseURL)
        : undefined;
    if (base && base.protocol !== "http:" && base.protocol !== "https:") {
      throw new Error("File redirect baseURL must use HTTP or HTTPS");
    }
    if (base && (base.search || base.hash)) {
      throw new Error("File redirect baseURL must not include query or hash");
    }
    this.downloadOrigin = base?.origin ?? "";
    this.downloadBasePath = base ? base.pathname.replace(/\/+$/, "") : "";
    this.downloadExpiresIn =
      this.redirectOptions.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN;
    if (!isValidLifetimeSeconds(this.downloadExpiresIn)) {
      throw new Error(
        "File redirect expiresIn must be between 1 and 604800 seconds",
      );
    }
  }

  /**
   * Creates an application JWT download link for a file the caller has already authorized.
   * @param key - Canonical object path relative to the storage root.
   * @param options - Authorized subject identity and optional per-link expiry override.
   * @returns Application download URL pointing to the file redirect controller.
   */
  async createFileDownloadUrl(
    key: string,
    options: FileDownloadUrlOptions,
  ): Promise<string> {
    return await this.signDownload(key, options, "permanent");
  }

  /**
   * Signs a temporary object without resolving a database identity.
   * @param key - Authorized temporary storage key.
   * @param options - Link lifetime and optional trusted media type.
   * @returns Signed application download link.
   */
  async createTemporaryFileDownloadUrl(
    key: string,
    options: Omit<FileDownloadUrlOptions, "subject">,
  ): Promise<string> {
    return await this.signDownload(
      key,
      { ...options, subject: key },
      "temporary",
    );
  }

  private async signDownload(
    key: string,
    options: FileDownloadUrlOptions,
    kind: "temporary" | "permanent",
  ): Promise<string> {
    if (!this.downloadPath) {
      throw new Error("Storage downloads are disabled");
    }
    if (typeof options.subject !== "string" || !options.subject.trim()) {
      throw new BadRequestException("Storage download subject is required");
    }

    const expiresIn = options.expiresIn ?? this.downloadExpiresIn;
    if (!isValidLifetimeSeconds(expiresIn)) {
      throw new BadRequestException(
        "Storage download expiry must be between 1 and 604800 seconds",
      );
    }
    if (
      !(kind === "temporary"
        ? isTemporaryFileKey(key)
        : isPermanentFileKey(key))
    ) {
      throw new BadRequestException("Invalid storage download key");
    }

    const url = this.getFileDownloadUrl(key);
    const token = await this.jwtService.sign(
      {
        bucket: this.fileStorageService.bucket,
        ...(this.fileStorageService.rootPath
          ? { rootPath: this.fileStorageService.rootPath }
          : {}),
        key,
        mimeType: options.mimeType ?? null,
      },
      {
        ...DOWNLOAD_JWT_SCOPE,
        subject: options.subject,
        expiresIn,
      },
    );
    const query = new URLSearchParams({ token });
    return `${url}?${query.toString()}`;
  }

  /**
   * Formats a stable link to the file redirect controller without an access token.
   * @param key - Canonical object key relative to the storage root.
   * @returns The configured download address for storing a file reference.
   */
  getFileDownloadUrl(key: string): string {
    if (!this.isObjectKey(key)) {
      throw new BadRequestException("Invalid storage download key");
    }
    return `${this.downloadOrigin}${this.downloadRoutePrefix()}${encodeStoragePath(key)}`;
  }

  /**
   * @returns Unsigned download URL that responds with an empty HTTP 404.
   */
  get missingFileDownloadUrl(): string {
    return this.getFileDownloadUrl(MISSING_FILE_DOWNLOAD_SEGMENT);
  }

  /**
   * Extracts the canonical storage-relative key from an application file download URL.
   * @param url - An absolute HTTP(S) or root-relative download link.
   * @returns Decoded storage key when the link matches the download route, otherwise `undefined`.
   */
  parseFileDownloadUrl(url: string): string | undefined {
    if (!this.downloadPath) {
      return undefined;
    }
    const pathname = this.extractDownloadPathname(url);
    if (!pathname) {
      return undefined;
    }
    const publicRoute = this.downloadRoutePrefix();
    const appRoute = this.appDownloadRoutePrefix();
    const matchedRoute = pathname.startsWith(publicRoute)
      ? publicRoute
      : url.startsWith("/") &&
          !url.startsWith("//") &&
          pathname.startsWith(appRoute)
        ? appRoute
        : undefined;
    if (!matchedRoute) {
      return undefined;
    }

    try {
      const key = decodeURIComponent(pathname.slice(matchedRoute.length));
      return this.isObjectKey(key) ? key : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Exchanges a verified download token for an S3 presigned URL with the matching deadline.
   * @param key - Object path requested by the client.
   * @param token - Download token from the query string.
   * @returns S3 presigned GET URL with the remaining token lifetime.
   * @internal
   */
  async resolveRedirectUrl(key: string, token: unknown): Promise<string> {
    if (!this.downloadPath) {
      throw new NotFoundException();
    }
    if (
      typeof token !== "string" ||
      (!isPermanentFileKey(key) && !isTemporaryFileKey(key))
    ) {
      throw new UnauthorizedException("Invalid file download");
    }

    const payload = await this.jwtService.verify(token, DOWNLOAD_JWT_SCOPE);
    if (
      payload.bucket !== this.fileStorageService.bucket ||
      (payload.rootPath ?? "") !== this.fileStorageService.rootPath ||
      payload.key !== key ||
      payload.exp === undefined
    ) {
      throw new UnauthorizedException("Invalid file download");
    }

    const signingDate = new Date();
    const expiresIn =
      Math.floor(payload.exp) - Math.floor(signingDate.getTime() / 1000);
    if (!isValidLifetimeSeconds(expiresIn)) {
      throw new UnauthorizedException("Invalid file download");
    }

    return await this.fileStorageService.presignGetObject(key, {
      expiresIn,
      signingDate,
      ResponseCacheControl: "no-store",
      ...getFilePreviewHeaders(payload.mimeType),
    });
  }

  private extractDownloadPathname(url: string): string | undefined {
    if (url.startsWith("/") && !url.startsWith("//")) {
      return url.split(/[?#]/, 1)[0];
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return undefined;
      }
      if (this.downloadOrigin && parsed.origin !== this.downloadOrigin) {
        return undefined;
      }
      return parsed.pathname;
    } catch {
      return undefined;
    }
  }

  private downloadRoutePrefix(): string {
    return `${this.downloadBasePath}${this.appDownloadRoutePrefix()}`;
  }

  private appDownloadRoutePrefix(): string {
    const prefix = this.applicationConfig?.getGlobalPrefix() ?? "";
    const path = this.downloadPath ?? DEFAULT_FILE_PATH;
    // Match Nest's slash joining at segment boundaries and preserve interior slashes.
    const controllerPath = path.startsWith("/") ? path : `/${path}`;
    const routePrefix = `${controllerPath.replace(/\/$/, "")}/`;
    const routePath = `${routePrefix}*key`;
    const excluded = this.applicationConfig
      ?.getGlobalPrefixOptions()
      .exclude?.some(
        (route) =>
          (route.requestMethod === RequestMethod.ALL ||
            route.requestMethod === RequestMethod.GET) &&
          route.pathRegex.test(routePath),
      );
    const prefixedPath = excluded
      ? routePrefix
      : `${prefix.replace(/\/$/, "")}${routePrefix}`;
    return prefixedPath.startsWith("/") ? prefixedPath : `/${prefixedPath}`;
  }

  private isObjectKey(key: string): boolean {
    return (
      Boolean(key) &&
      !key.includes("\\") &&
      key.split("/").every((segment) => isValidPathSegment(segment))
    );
  }
}
