import { NestFactory } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import type { DynamicModule, Type } from "@nestjs/common";
import { ModuleRef, type NestApplicationContext } from "@nestjs/core";
import { Builtins, Cli } from "clipanion";

import { CommandModule } from "./command.module.js";
import { CommandRegistry } from "./command.registry.js";
import type { CommandFactoryOptions } from "./interfaces/command-factory-options.interface.js";
import type { CommandHost } from "./interfaces/command-host.interface.js";

/** Boots a standalone Nest context, runs one command, then closes its resources. */
export class CommandFactory {
  /**
   * Executes commands declared in the root module and its imported modules.
   * Called once by the CLI bootstrap in each process.
   * @param rootModule - Application module containing or importing command providers.
   * @param options - Arguments, help configuration and Nest settings.
   * @returns The command exit code, also assigned to process.exitCode.
   */
  static async run(
    rootModule: Type | DynamicModule,
    options: CommandFactoryOptions = {},
  ): Promise<number> {
    try {
      const app = await NestFactory.createApplicationContext(
        {
          module: class CommandRootModule {},
          imports: [CommandModule, rootModule],
        },
        { logger: false, ...options.contextOptions, abortOnError: false },
      );
      const host: CommandHost = { app };
      let exitCode: number;
      try {
        const cli = new Cli({ binaryName: "nb", ...options });
        cli.register(Builtins.HelpCommand);
        if (options.binaryVersion) {
          cli.register(Builtins.VersionCommand);
        }
        const paths = app.get(CommandRegistry, { strict: false }).register(cli);
        const args = options.args ?? process.argv.slice(2);
        const matches = paths.filter((path) =>
          args.every((arg, index) => path[index] === arg),
        );
        const commandArgs =
          !args.length ||
          (matches.length > 0 &&
            matches.every((path) => path.length > args.length))
            ? [...args, "--help"]
            : args;
        const context = { ...options.context, host };
        exitCode = await RequestContext.run(
          () => cli.run(commandArgs, context),
          {
            moduleRef: app.get(ModuleRef),
            parent: null,
            type: "command",
          },
        );
      } finally {
        const application: Pick<NestApplicationContext, "close"> = app;
        await application.close(host.shutdownSignal);
      }
      process.exitCode = exitCode;
      return exitCode;
    } catch (error) {
      process.exitCode = 1;
      throw error;
    }
  }
}
