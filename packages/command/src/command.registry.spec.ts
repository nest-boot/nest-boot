import "reflect-metadata";

import { Injectable, Module, type ModuleMetadata, Scope } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Cli } from "clipanion";

import { CommandModule } from "./command.module.js";
import { CommandRegistry } from "./command.registry.js";
import { BaseCommand } from "./commands/base.command.js";
import { Command } from "./decorators/command.decorator.js";

/**
 * Registers command providers using the actual Nest discovery service.
 * @param providers - Application command providers.
 * @returns Registered command paths.
 */
async function register(
  providers: ModuleMetadata["providers"],
): Promise<string[][]> {
  @Module({ imports: [CommandModule], providers })
  class AppModule {}
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    return app.get(CommandRegistry).register(new Cli());
  } finally {
    await app.close();
  }
}

describe("CommandRegistry", () => {
  it("rejects a decorated provider that does not extend BaseCommand", async () => {
    @Command({ paths: [["invalid"]] })
    class InvalidCommand {}
    await expect(register([InvalidCommand])).rejects.toThrow(
      "must extend BaseCommand",
    );
  });

  it.each([
    { paths: [], message: "must declare at least one path" },
    { paths: [[]], message: "has an invalid path" },
    { paths: [[""]], message: "has an invalid path" },
    { paths: [["bad path"]], message: "has an invalid path" },
    { paths: [["valid", ""]], message: "has an invalid path" },
  ])("rejects invalid command paths $paths", async ({ paths, message }) => {
    @Command({ paths })
    class InvalidCommand extends BaseCommand {
      async execute() {
        await Promise.resolve();
      }
    }
    await expect(register([InvalidCommand])).rejects.toThrow(message);
  });

  it("rejects duplicate command paths", async () => {
    @Command({ paths: [["greet"]] })
    class FirstCommand extends BaseCommand {
      async execute() {
        await Promise.resolve();
      }
    }
    @Command({ paths: [["greet"]] })
    class DuplicateCommand extends BaseCommand {
      async execute() {
        await Promise.resolve();
      }
    }
    await expect(register([FirstCommand, DuplicateCommand])).rejects.toThrow(
      "Duplicate command path: greet",
    );
  });

  it.each([Scope.REQUEST, Scope.TRANSIENT])(
    "rejects non-singleton (%s) commands",
    async (scope) => {
      @Injectable({ scope })
      @Command({ paths: [["scoped"]] })
      class ScopedCommand extends BaseCommand {
        async execute() {
          await Promise.resolve();
        }
      }
      await expect(register([ScopedCommand])).rejects.toThrow(
        "singleton dependencies",
      );
    },
  );
});
