import { Inject, Injectable, Scope } from "@nestjs/common";
import { DiscoveryService, Reflector } from "@nestjs/core";
import {
  type Cli,
  Command as ClipanionCommand,
  type CommandClass,
} from "clipanion";

import { COMMAND_OPTIONS } from "./command.constants.js";
import { BaseCommand } from "./commands/base.command.js";
import type { CommandOptions } from "./interfaces/command-options.interface.js";

/** Discovers command providers across imported Nest modules. */
@Injectable()
export class CommandRegistry {
  constructor(
    @Inject(DiscoveryService)
    private readonly discoveryService: DiscoveryService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  /**
   * Registers command adapters while retaining the actual Nest provider instances.
   * @param cli - Parser receiving all commands in this application context.
   * @returns Registered command paths, including aliases.
   */
  register(cli: Cli): string[][] {
    const paths = new Map<string, string[]>();
    const instances = new Set<BaseCommand>();
    const adapters = new Map<CommandClass, CommandClass>();
    for (const wrapper of this.discoveryService.getProviders()) {
      if (!wrapper.metatype) {
        continue;
      }
      const options = this.reflector.get<CommandOptions | undefined>(
        COMMAND_OPTIONS,
        wrapper.metatype,
      );
      if (!options) {
        continue;
      }
      if (
        wrapper.scope === Scope.TRANSIENT ||
        !wrapper.isDependencyTreeStatic()
      ) {
        throw new Error(
          `Command ${String(wrapper.name)} must use singleton dependencies.`,
        );
      }
      const instance: unknown = wrapper.instance;
      if (!(instance instanceof BaseCommand)) {
        throw new Error(
          `Command ${String(wrapper.name)} must extend BaseCommand.`,
        );
      }
      if (instances.has(instance)) {
        continue;
      }
      instances.add(instance);
      if (!options.paths.length) {
        throw new Error(
          `Command ${String(wrapper.name)} must declare at least one path.`,
        );
      }
      for (const path of options.paths) {
        if (
          !path.length ||
          path.some((segment) => !segment || /\s/.test(segment))
        ) {
          throw new Error(
            `Command ${String(wrapper.name)} has an invalid path.`,
          );
        }
        const key = JSON.stringify(path);
        if (paths.has(key)) {
          throw new Error(`Duplicate command path: ${path.join(" ")}`);
        }
        paths.set(key, path);
      }
      cli.register(this.createAdapter(instance, options, adapters));
    }
    return [...paths.values()];
  }

  /**
   * Bridges Clipanion's no-argument constructor to a Nest-owned provider.
   * @param instance - Initialized command with its injected dependencies.
   * @param options - Command paths and help text.
   * @param adapters - Registered parser classes keyed by their Nest command class.
   * @returns The class used only for argument parsing.
   */
  private createAdapter(
    instance: BaseCommand,
    options: CommandOptions,
    adapters: Map<CommandClass, CommandClass>,
  ) {
    const definitions = Object.fromEntries(
      Object.entries(instance).filter(
        ([, value]) =>
          typeof value === "object" &&
          value !== null &&
          Reflect.get(value, ClipanionCommand.isOption) === true,
      ),
    );
    const stateKeys = [
      ...Object.keys(definitions),
      "context",
      "cli",
      "path",
      "help",
      "tokens",
    ];
    const commandClass = instance.constructor;
    class CommandAdapter extends ClipanionCommand {
      static paths = options.paths;
      static usage = options.usage ?? {};
      static schema = commandClass.schema;
      private executionStarted = false;

      constructor() {
        super();
        Object.assign(this, definitions);
      }

      /**
       * Copies parser state before invoking either execution or error handling.
       */
      private syncState(): void {
        for (const key of stateKeys) {
          Reflect.set(instance, key, Reflect.get(this, key));
        }
        // Clipanion registers the adapter; helpers must receive that identity.
        const cli = this.cli;
        const resolveClass = (command: CommandClass) =>
          adapters.get(command) ?? command;
        const resolveInstance = (
          command: ClipanionCommand | null | undefined,
        ) => {
          const Adapter = command && adapters.get(command.constructor);
          return Adapter
            ? command === instance
              ? this
              : new Adapter()
            : command;
        };
        instance.cli = {
          ...cli,
          run: async (...args) => {
            const state = Object.fromEntries(
              stateKeys.map((key) => [key, Reflect.get(instance, key)]),
            );
            try {
              return await cli.run(...args);
            } finally {
              Object.assign(instance, state);
            }
          },
          definition: (command) => cli.definition(resolveClass(command)),
          usage: (command, options) =>
            cli.usage(
              typeof command === "function"
                ? resolveClass(command)
                : resolveInstance(command),
              options,
            ),
          error: (error, options) =>
            cli.error(
              error,
              options && {
                ...options,
                command: resolveInstance(options.command),
              },
            ),
        };
      }

      /**
       * Runs the Nest provider with its parsed options and CLI context.
       * @returns The optional command exit code.
       */
      async execute(): Promise<number | undefined> {
        this.syncState();
        this.executionStarted = true;
        return (await instance.execute()) ?? undefined;
      }

      /**
       * Preserves custom command error handling on the Nest instance.
       * @param error - Failure raised while executing the command.
       */
      async catch(error: Error): Promise<void> {
        // Schema failures precede execute(); execution failures already have
        // initialized state, including any changes made by the Nest command.
        if (!this.executionStarted) {
          this.syncState();
        }
        await instance.catch(error);
      }
    }
    adapters.set(commandClass, CommandAdapter);
    return CommandAdapter;
  }
}
