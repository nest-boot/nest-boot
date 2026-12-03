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

import { FileLinkService } from "../services/file-link.service.js";
import { MISSING_FILE_DOWNLOAD_SEGMENT } from "../storage.constants.js";
import { DEFAULT_FILE_PATH } from "../utils/resolve-download-path.util.js";

/** Validates storage download requests and redirects to S3. */
@Controller({
  path: DEFAULT_FILE_PATH,
  version: VERSION_NEUTRAL,
})
export class FileRedirectController {
  /**
   * Creates a FileRedirectController instance.
   * @param fileLinkService - Service that verifies file links and resolves the redirect target.
   * @param httpAdapterHost - HTTP adapter for empty responses and redirects.
   */
  constructor(
    private readonly fileLinkService: FileLinkService,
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
  async redirect(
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

    const url = await this.fileLinkService.resolveRedirectUrl(path, token);
    httpAdapter.redirect(response, HttpStatus.FOUND, url);
  }
}
