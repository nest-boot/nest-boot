import { RequestContext } from "@nest-boot/request-context";
import type { DynamicModule, Type } from "@nestjs/common";
import {
  ModuleRef,
  type NestApplicationContext,
  NestFactory,
} from "@nestjs/core";
import { Builtins, Cli } from "clipanion";

import { CommandModule } from "./command.module.js";
import { CommandRegistry } from "./command.registry.js";
import type { CommandContext } from "./interfaces/command-context.interface.js";
import type { CommandFactoryOptions } from "./interfaces/command-factory-options.interface.js";

type CommandImport = Type | DynamicModule;

/** Boots a standalone Nest context, runs one command, then closes its resources. */
export class CommandFactory {
  /**
   * Executes commands declared by the supplied modules and their imports.
   * @param rootModule - Application module or list of modules to import into the CLI.
   * @param options - Arguments, help configuration and Nest settings.
   * @returns The command exit code, also assigned to process.exitCode.
   */
  static async run(
    rootModule: CommandImport | CommandImport[],
    options: CommandFactoryOptions = {},
  ): Promise<number> {
    try {
      const imports = Array.isArray(rootModule) ? rootModule : [rootModule];
      const app = await NestFactory.createApplicationContext(
        {
          module: class CommandRootModule {},
          imports: [CommandModule, ...imports],
        },
        { logger: false, ...options.contextOptions, abortOnError: false },
      );
      const shutdown: CommandContext["shutdown"] = {};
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
        const context = { ...options.context, app, shutdown };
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
        await application.close(shutdown.signal);
      }
      process.exitCode = exitCode;
      return exitCode;
    } catch (error) {
      process.exitCode = 1;
      throw error;
    }
  }
}
