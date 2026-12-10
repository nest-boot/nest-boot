import { AsyncResource } from "node:async_hooks";
import { once } from "node:events";
import { type REPLServer, start } from "node:repl";
import { Transform } from "node:stream";

import { NestFactory } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import { type DynamicModule, Logger, type Type } from "@nestjs/common";
import { clc } from "@nestjs/common/utils/cli-colors.util";
import { ModuleRef } from "@nestjs/core";
import { assignToObject } from "@nestjs/core/repl/assign-to-object.util";
import { REPL_INITIALIZED_MESSAGE } from "@nestjs/core/repl/constants";
import { ReplContext } from "@nestjs/core/repl/repl-context";
import { ReplLogger } from "@nestjs/core/repl/repl-logger";
import { defineDefaultCommandsOnRepl } from "@nestjs/core/repl/repl-native-commands";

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
  /**
   * Keeps middleware active until the terminal exits.
   * @param publish - Resolves the caller with the running REPL.
   */
  async function runSession(publish: (server: REPLServer) => void) {
    try {
      const { globalScope } = new ReplContext(app);
      Logger.log(REPL_INITIALIZED_MESSAGE);
      await RequestContext.run(
        async () => {
          const resource = new AsyncResource("REPL");
          const input = new Transform({
            transform(chunk, _encoding, callback) {
              resource.runInAsyncScope(callback, null, null, chunk);
            },
          });
          let server: REPLServer | undefined;
          try {
            server = start({
              input: new Proxy(input, {
                get(target, key, receiver) {
                  if (key in target) {
                    return Reflect.get(target, key, receiver);
                  }
                  const value: unknown = Reflect.get(process.stdin, key);
                  return typeof value === "function"
                    ? value.bind(process.stdin)
                    : value;
                },
              }),
              output: process.stdout,
              prompt: clc.green("> "),
              ignoreUndefined: true,
            });
            assignToObject(server.context, globalScope);
            server.on("reset", (context: object) =>
              assignToObject(context, globalScope),
            );
            defineDefaultCommandsOnRepl(server);
            const exited = once(server, "exit");
            process.stdin.pipe(input);
            started = true;
            publish(server);
            await exited;
          } finally {
            if (!started) {
              server?.close();
            }
            process.stdin.unpipe(input);
            input.destroy();
            resource.emitDestroy();
          }
        },
        { moduleRef: app.get(ModuleRef), parent: null, type: "repl" },
      );
      if (!started) {
        throw new Error(
          "REPL request middleware ended before the session started.",
        );
      }
    } finally {
      await app.close();
    }
  }
  return await new Promise<REPLServer>((resolve, reject) => {
    void runSession(resolve).catch((error: unknown) => {
      if (started) {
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
