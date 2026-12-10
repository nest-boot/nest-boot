import type { REPLServer } from "node:repl";

import { NestFactory } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import { type DynamicModule, Logger, type Type } from "@nestjs/common";
import { ModuleRef, type NestApplicationContext } from "@nestjs/core";
import { REPL_INITIALIZED_MESSAGE } from "@nestjs/core/repl/constants";
import { ReplContext } from "@nestjs/core/repl/repl-context";
import { ReplLogger } from "@nestjs/core/repl/repl-logger";

import { runReplSession } from "./run-repl-session.util.js";

/**
 * Opens a Nest REPL with one request context for the lifetime of the session.
 * @param module - Root module for the standalone application.
 * @returns The running REPL server. Exiting the session also shuts down Nest.
 */
export async function repl(module: Type | DynamicModule): Promise<REPLServer> {
  const app = await NestFactory.createApplicationContext(module, {
    abortOnError: false,
    logger: new ReplLogger(),
  });
  let started = false;
  const termination = new AbortController();
  // Closing the session releases Nest's resources. The host owns process exit.
  const onSigterm = () => {
    termination.abort();
  };
  process.on("SIGTERM", onSigterm);
  /**
   * Keeps middleware active until the terminal exits.
   * @param publish - Resolves the caller with the running REPL.
   */
  async function runSession(publish: (server: REPLServer) => void) {
    try {
      const { globalScope } = new ReplContext(app);
      Logger.log(REPL_INITIALIZED_MESSAGE);
      await RequestContext.run(
        () =>
          runReplSession(globalScope, termination.signal, (server) => {
            started = true;
            publish(server);
          }),
        { moduleRef: app.get(ModuleRef), parent: null, type: "repl" },
      );
      if (!started) {
        throw new Error(
          "REPL request middleware ended before the session started.",
        );
      }
    } finally {
      try {
        // Nest's concrete standalone context exposes close(signal) for lifecycle hooks.
        const context: Pick<NestApplicationContext, "close"> = app;
        await context.close(termination.signal.aborted ? "SIGTERM" : undefined);
      } finally {
        process.off("SIGTERM", onSigterm);
      }
    }
  }
  return await new Promise<REPLServer>((resolve, reject) => {
    void runSession(resolve).catch((error: unknown) => {
      if (started) {
        if (!Number(process.exitCode)) {
          process.exitCode = 1;
        }
        Logger.error(error, "REPL");
      } else {
        reject(
          error instanceof Error
            ? error
            : new Error("REPL startup failed", { cause: error }),
        );
      }
    });
  });
}
