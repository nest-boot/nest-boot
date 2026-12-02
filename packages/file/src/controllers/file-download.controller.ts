import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Param,
  Query,
  Res,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import { FileStorageService } from "../services/file-storage.service.js";
import {
  MISSING_FILE_DOWNLOAD_SEGMENT,
  RESOLVE_FILE_DOWNLOAD_URL,
} from "../storage.constants.js";
import { DEFAULT_STORAGE_DOWNLOAD_PATH } from "../utils/resolve-storage-route-path.util.js";

/** Validates storage download requests and redirects to S3. */
@Controller({
  path: DEFAULT_STORAGE_DOWNLOAD_PATH,
  version: VERSION_NEUTRAL,
})
export class FileDownloadController {
  /**
   * Creates a FileDownloadController instance.
   * @param fileStorageService - Storage service that verifies tokens and signs S3 redirects.
   * @param httpAdapterHost - HTTP adapter for empty responses and redirects.
   */
  constructor(
    private readonly fileStorageService: FileStorageService,
    private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  /**
   * Verifies the query download token and redirects the client to S3.
   * @param key - Wildcard path segments identifying the requested file.
   * @param token - Signed JWT download token from the query string.
   * @param response - Native HTTP response.
   */
  // Express 5 path-to-regexp named wildcard; Nest Boot HTTP packages target Express 5.
  @Get("*key")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(
    @Param("key") key: string[],
    @Query("token") token: unknown,
    @Res() response: unknown,
  ): Promise<void> {
    const path = key.join("/");
    const { httpAdapter } = this.httpAdapterHost;
    if (path === MISSING_FILE_DOWNLOAD_SEGMENT && token === undefined) {
      httpAdapter.reply(response, undefined, HttpStatus.NOT_FOUND);
      return;
    }

    const url = await this.fileStorageService[RESOLVE_FILE_DOWNLOAD_URL](
      path,
      token,
    );
    httpAdapter.redirect(response, HttpStatus.FOUND, url);
  }
}
