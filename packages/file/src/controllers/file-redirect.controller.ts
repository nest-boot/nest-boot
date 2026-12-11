import {
  Get,
  Header,
  HttpStatus,
  Injectable,
  Param,
  Query,
  Res,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import { MISSING_FILE_DOWNLOAD_SEGMENT } from "../file.constants.js";
import { FileLinkService } from "../services/file-link.service.js";

/** Validates storage download requests and redirects to S3. */
@Injectable()
export abstract class FileRedirectController {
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
    if (path === MISSING_FILE_DOWNLOAD_SEGMENT) {
      httpAdapter.reply(response, undefined, HttpStatus.NOT_FOUND);
      return;
    }

    const url = await this.fileLinkService.resolveRedirectUrl(path, token);
    httpAdapter.redirect(response, HttpStatus.FOUND, url);
  }
}
