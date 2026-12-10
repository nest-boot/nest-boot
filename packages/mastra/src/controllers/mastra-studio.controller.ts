import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  escapeStudioHtmlValue,
  injectStudioHtmlConfig,
  normalizeStudioBase,
} from "@mastra/deployer/build";
import {
  MASTRA_OPTIONS,
  type MastraModuleOptions as AdapterOptions,
} from "@mastra/nestjs";
import { Public } from "@nest-boot/common";
import {
  Controller,
  Get,
  Header,
  Inject,
  type MessageEvent,
  NotFoundException,
  type OnApplicationBootstrap,
  Param,
  RequestMethod,
  Res,
  Sse,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";
import type { Response } from "express";
import { concat, interval, map, type Observable, of } from "rxjs";

import { isGlobalPrefixExcluded } from "../utils/is-global-prefix-excluded.util.js";
import { looksLikeMissingAsset } from "../utils/looks-like-missing-asset.util.js";
import { resolveMastraStudioDistDir } from "../utils/resolve-mastra-studio-dist-dir.util.js";

/** Serves the Studio application shell, bundled assets and refresh stream. */
@Public()
@Controller({ path: "studio", version: VERSION_NEUTRAL })
export class MastraStudioController implements OnApplicationBootstrap {
  private readonly instanceId = randomUUID();
  private readonly directory = resolveMastraStudioDistDir();
  private indexHtml = "";

  constructor(
    @Inject(MASTRA_OPTIONS)
    private readonly server: AdapterOptions & { prefix: string },
    private readonly applicationConfig: ApplicationConfig,
  ) {}

  /** Renders the shell once after the host has configured its global prefix. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.directory) {
      return;
    }
    const indexPath = path.join(this.directory, "index.html");
    const prefix = normalizeStudioBase(
      this.applicationConfig.getGlobalPrefix(),
    );
    const api = this.server.prefix;
    const studioPath = api + "/studio";
    const apiPrefix =
      isGlobalPrefixExcluded(this.applicationConfig, api, RequestMethod.ALL) ||
      isGlobalPrefixExcluded(
        this.applicationConfig,
        api + "/agents",
        RequestMethod.GET,
      )
        ? api
        : prefix + api;
    const studioBasePath = isGlobalPrefixExcluded(
      this.applicationConfig,
      studioPath,
      RequestMethod.GET,
    )
      ? studioPath
      : prefix + studioPath;
    this.indexHtml = injectStudioHtmlConfig(await readFile(indexPath, "utf8"), {
      basePath: studioBasePath,
      host: "window.location.hostname",
      port: "(window.location.port || (window.location.protocol === 'https:' ? '443' : '80'))",
      protocol: "window.location.protocol.slice(0, -1)",
      apiPrefix: `'${escapeStudioHtmlValue(apiPrefix)}'`,
      cloudApiEndpoint: `''`,
      autoDetectUrl: `'true'`,
      hideCloudCta: "'true'",
      telemetryDisabled: "'true'",
      experimentalFeatures: `'false'`,
      templates: `'false'`,
      requestContextPresets: `''`,
      experimentalUI: `'false'`,
      agentSignals: `'true'`,
      signalsUI: `'false'`,
      organizationId: `''`,
      platformProjectId: `''`,
      platformObservabilityEndpoint: `''`,
      devServerInstanceId: `'${escapeStudioHtmlValue(this.instanceId)}'`,
    });
  }

  /**
   * Keeps the browser connected and identifies the running Studio instance.
   * @returns Events until the client disconnects.
   */
  @Sse("refresh-events")
  @Header("X-Accel-Buffering", "no")
  refresh(): Observable<MessageEvent> {
    if (!this.directory) {
      throw new NotFoundException();
    }
    return concat(
      of({ id: this.instanceId, data: "connected" }),
      interval(30_000).pipe(map(() => ({ type: "ping", data: "" }))),
    );
  }

  /**
   * Returns a bundled asset or the rendered shell for a Studio page.
   * @param segments - Path segments relative to the Studio route.
   * @param response - Express response.
   */
  @Get(["", "{*path}"])
  serve(
    @Param("path") segments: string[] | undefined,
    @Res() response: Response,
  ): void {
    if (!this.directory) {
      throw new NotFoundException();
    }
    const parts = segments ?? [];
    if (parts.some((part) => part.startsWith(".") || /[\\/\0]/.test(part))) {
      throw new NotFoundException();
    }
    const file = parts.join("/");
    if (file !== "index.html" && looksLikeMissingAsset("/" + file)) {
      response.sendFile(file, {
        root: this.directory,
        ...(file.startsWith("assets/")
          ? { maxAge: "1y", immutable: true }
          : {}),
      });
      return;
    }
    response.type("html").set("Cache-Control", "no-cache").send(this.indexHtml);
  }
}
