import "reflect-metadata";

import { Writable } from "node:stream";

import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, Module } from "@nestjs/common";
import { Builtins, UsageError } from "clipanion";

import {
  BaseCommand,
  Command,
  CommandFactory,
  CommandModule,
  Option,
} from "../../src/index.js";

const events: string[] = [];

const calls: {
  name: string;
  loud: boolean;
  identity: boolean;
  tokens: BaseCommand["tokens"];
}[] = [];

@Injectable()
class GreetingService {
  format(name: string, loud: boolean) {
    return loud ? name.toUpperCase() : name;
  }
  onApplicationShutdown() {
    events.push("closed");
  }
}

@Command({
  paths: [["greet"], ["hello", "user"]],
  usage: { description: "Greet a user." },
})
class GreetingCommand extends BaseCommand {
  name = Option.String({ required: true });
  loud = Option.Boolean("--loud", false);
  #identity = this;
  constructor(
    @Inject(GreetingService)
    private readonly greetingService: GreetingService,
  ) {
    super();
  }
  async execute() {
    calls.push({
      name: this.name,
      loud: this.loud,
      identity: this.#identity === this,
      tokens: this.tokens,
    });
    this.context.stdout.write(
      this.greetingService.format(this.name, this.loud),
    );
    await Promise.resolve();
  }
}

@Module({ providers: [GreetingService, GreetingCommand] })
class FeatureModule {}

@Module({ imports: [FeatureModule] })
class CliModule {}

/**
 * Creates writable capture streams for CLI stdout/stderr assertions.
 * @returns Captured command output and test streams.
 */
function capture() {
  const chunks: string[] = [];
  const stdout = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    },
  });
  return { stdout, stderr: stdout, output: () => chunks.join("") };
}

let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousExitCode = process.exitCode;
  events.length = 0;
  calls.length = 0;
});

afterEach(() => {
  process.exitCode = previousExitCode;
});

it("discovers commands in another module and preserves the Nest instance and its injection", async () => {
  const output = capture();
  expect(
    await CommandFactory.run(CliModule, {
      args: ["hello", "user", "Alice", "--loud"],
      context: output,
    }),
  ).toBe(0);
  expect(output.output()).toBe("ALICE");
  expect(calls).toEqual([
    {
      name: "Alice",
      loud: true,
      identity: true,
      tokens: [
        { segmentIndex: 0, type: "path" },
        { segmentIndex: 1, type: "path" },
        { segmentIndex: 2, type: "positional" },
        { segmentIndex: 3, type: "option", option: "--loud" },
      ],
    },
  ]);
  expect(events).toEqual(["closed"]);
});

it("reads arguments from process.argv when bootstrap options omit them", async () => {
  const previousArgv = process.argv;
  const output = capture();
  process.argv = [...previousArgv.slice(0, 2), "greet", "Alice"];
  try {
    expect(await CommandFactory.run(CliModule, { context: output })).toBe(0);
    expect(output.output()).toBe("Alice");
    expect(events).toEqual(["closed"]);
  } finally {
    process.argv = previousArgv;
  }
});

it.each(
  [[], ["--help"], ["greet", "--help"], ["hello"], ["hello", "--help"]].map(
    (args) => [args],
  ),
)("shows help and closes the context for %j", async (args) => {
  const output = capture();
  expect(await CommandFactory.run(CliModule, { args, context: output })).toBe(
    0,
  );
  expect(process.exitCode).toBe(0);
  expect(output.output()).toContain("Greet a user");
  expect(calls).toEqual([]);
  expect(events).toEqual(["closed"]);
});

it.each(
  [["project"], ["project", "task"], ["project", "task", "--help"]].map(
    (args) => [args],
  ),
)("lists only matching subcommands for the prefix %j", async (args) => {
  const execute = vi.fn(() => Promise.resolve());
  @Command({
    paths: [
      ["project", "task", "create"],
      ["task", "create"],
    ],
    usage: { description: "Create a task." },
  })
  class CreateCommand extends BaseCommand {
    async execute() {
      await execute();
    }
  }
  @Command({
    paths: [["project", "task", "list"]],
    usage: { description: "List tasks." },
  })
  class ListCommand extends BaseCommand {
    async execute() {
      await execute();
    }
  }
  @Command({
    paths: [["project", "show"]],
    usage: { description: "Show the project." },
  })
  class ShowCommand extends BaseCommand {
    async execute() {
      await execute();
    }
  }
  @Module({
    imports: [CommandModule, FeatureModule],
    providers: [CreateCommand, ListCommand, ShowCommand],
  })
  class ProjectModule {}
  const output = capture();
  expect(
    await CommandFactory.run(ProjectModule, { args, context: output }),
  ).toBe(0);
  expect(process.exitCode).toBe(0);
  expect(output.output()).toContain("nb project task create");
  expect(output.output()).toContain("nb project task list");
  if (args.length === 1) {
    expect(output.output()).toContain("nb project show");
  } else {
    expect(output.output()).not.toContain("nb project show");
  }
  expect(output.output()).not.toContain("nb greet");
  expect(execute).not.toHaveBeenCalled();
  expect(calls).toEqual([]);
  expect(events).toEqual(["closed"]);
});

it.each(
  [["unknown"], ["greet"], ["greet", "Alice", "--missing"]].map((args) => [
    args,
  ]),
)("returns failure and closes on invalid arguments %j", async (args) => {
  const output = capture();
  expect(await CommandFactory.run(CliModule, { args, context: output })).toBe(
    1,
  );
  expect(process.exitCode).toBe(1);
  expect(output.output()).toBeTruthy();
  expect(calls).toEqual([]);
  expect(events).toEqual(["closed"]);
});

it("executes a complete command even when it is also a prefix of another path", async () => {
  @Command({ paths: [["project"], ["project", "show"]] })
  class ProjectCommand extends BaseCommand {
    execute() {
      this.context.stdout.write(this.path.join(" "));
      return Promise.resolve();
    }
  }
  @Module({ imports: [CommandModule], providers: [ProjectCommand] })
  class ProjectModule {}
  const output = capture();
  expect(
    await CommandFactory.run(ProjectModule, {
      args: ["project"],
      context: output,
    }),
  ).toBe(0);
  expect(output.output()).toBe("project");
});

it("imports static and dynamic modules into one CLI context", async () => {
  @Command({ paths: [["extra"]], usage: { description: "Extra command." } })
  class ExtraCommand extends BaseCommand {
    execute() {
      return Promise.resolve();
    }
  }
  const output = capture();
  const code = await CommandFactory.run(
    [CliModule, { module: class CliFeature {}, providers: [ExtraCommand] }],
    { args: ["--help"], context: output },
  );
  expect(code).toBe(0);
  expect(output.output()).toContain("Greet a user");
  expect(output.output()).toContain("Extra command.");
  expect(events).toEqual(["closed"]);
});

it("supports a version without running a command", async () => {
  const output = capture();
  expect(
    await CommandFactory.run(
      { module: class VersionModule {}, imports: [FeatureModule] },
      { args: ["--version"], binaryVersion: "1.2.3", context: output },
    ),
  ).toBe(0);
  expect(output.output()).toContain("1.2.3");
  expect(events).toEqual(["closed"]);
});

it("closes the application and sets exitCode=1 on execution or registration failure", async () => {
  @Command({ paths: [["fail"]] })
  class FailingCommand extends BaseCommand {
    async execute(): Promise<void> {
      await Promise.reject(new Error("failed command"));
    }
  }
  @Module({
    imports: [CommandModule],
    providers: [GreetingService, FailingCommand],
  })
  class FailureModule {}
  const output = capture();
  expect(
    await CommandFactory.run(FailureModule, {
      args: ["fail"],
      context: output,
    }),
  ).toBe(1);
  expect(process.exitCode).toBe(1);
  expect(output.output()).toContain("failed command");
  expect(events).toEqual(["closed"]);

  events.length = 0;
  @Command({ paths: [["greet"]] })
  class DuplicateCommand extends BaseCommand {
    async execute() {
      await Promise.resolve();
    }
  }
  @Module({
    imports: [CommandModule, FeatureModule],
    providers: [DuplicateCommand],
  })
  class DuplicateModule {}
  await expect(
    CommandFactory.run(DuplicateModule, { args: [] }),
  ).rejects.toThrow("Duplicate command path");
  expect(process.exitCode).toBe(1);
  expect(events).toEqual(["closed"]);
});

it("runs initialization, command execution inside a command RequestContext, and shutdown in order", async () => {
  const lifecycle: string[] = [];
  @Command({ paths: [["context"]] })
  class ContextCommand extends BaseCommand {
    constructor(
      @Inject(GreetingService)
      private readonly greetingService: GreetingService,
    ) {
      super();
    }
    onModuleInit() {
      lifecycle.push("init");
    }
    async execute() {
      const context = RequestContext.current();
      await Promise.resolve();
      expect(RequestContext.current()).toBe(context);
      expect(context.type).toBe("command");
      expect(this.context.app.get(GreetingService)).toBe(this.greetingService);
      expect(this.context.shutdown.signal).toBeUndefined();
      expect(RequestContext.get(GreetingService)).toBe(this.greetingService);
      lifecycle.push("execute");
    }
    onApplicationShutdown() {
      lifecycle.push("shutdown");
    }
  }
  @Module({
    imports: [CommandModule],
    providers: [GreetingService, ContextCommand],
  })
  class AppModule {}
  await CommandFactory.run(AppModule, { args: ["context"] });
  expect(lifecycle).toEqual(["init", "execute", "shutdown"]);
  expect(RequestContext.isActive()).toBe(false);
});

it("keeps the command context and mutated state available in catch() and clears it afterwards", async () => {
  let executing: InstanceType<typeof RequestContext> | undefined;
  @Command({ paths: [["fail-with-context"]] })
  class FailingCommand extends BaseCommand {
    name = Option.String({ required: true });
    async execute() {
      this.name = "updated during execution";
      executing = RequestContext.current();
      await Promise.reject(new Error("expected failure"));
    }
    async catch() {
      await Promise.resolve();
      expect(RequestContext.current()).toBe(executing);
      expect(this.name).toBe("updated during execution");
    }
  }
  @Module({ imports: [CommandModule], providers: [FailingCommand] })
  class AppModule {}
  await CommandFactory.run(AppModule, {
    args: ["fail-with-context", "original"],
    context: capture(),
  });
  expect(executing?.type).toBe("command");
  expect(RequestContext.isActive()).toBe(false);
});

it("copies parsed options and CLI state to custom error handlers after schema validation fails", async () => {
  let executed = false;
  let handled = false;
  @Command({ paths: [["validate"]] })
  class ValidationCommand extends BaseCommand {
    static schema: NonNullable<typeof BaseCommand.schema> = [() => false];
    name = Option.String({ required: true });
    loud = Option.Boolean("--loud", false);
    async execute() {
      executed = true;
      await Promise.resolve();
    }
    async catch(error: Error) {
      handled = true;
      expect(error.message).toContain("Invalid option schema");
      expect(this.name).toBe("Alice");
      expect(this.loud).toBe(true);
      expect(this.path).toEqual(["validate"]);
      expect(this.help).toBe(false);
      expect(this.tokens).toEqual([
        { segmentIndex: 0, type: "path" },
        { segmentIndex: 1, type: "positional" },
        { segmentIndex: 2, type: "option", option: "--loud" },
      ]);
      expect(this.cli.binaryName).toBe("nb");
      expect(RequestContext.current().type).toBe("command");
      this.context.stdout.write(`Handled:${this.name}`);
      await Promise.resolve();
    }
  }
  @Module({ imports: [CommandModule], providers: [ValidationCommand] })
  class AppModule {}
  const output = capture();
  expect(
    await CommandFactory.run(AppModule, {
      args: ["validate", "Alice", "--loud"],
      context: output,
    }),
  ).toBe(0);
  expect(executed).toBe(false);
  expect(handled).toBe(true);
  expect(output.output()).toBe("Handled:Alice");
});

it.each(["execute", "schema"])(
  "supports command-aware CLI helpers during %s handling",
  async (phase) => {
    @Command({
      paths: [["sibling"]],
      usage: { description: "Sibling command." },
    })
    class SiblingCommand extends BaseCommand {
      async execute() {
        await Promise.resolve();
      }
    }
    @Command({
      paths: [["helpers"]],
      usage: { description: "Render command help." },
    })
    class HelperCommand extends BaseCommand {
      static schema: NonNullable<typeof BaseCommand.schema> = [
        () => phase === "execute",
      ];
      loud = Option.Boolean("--loud", false);
      constructor(
        @Inject(GreetingService)
        private readonly greetingService: GreetingService,
        @Inject(SiblingCommand)
        private readonly siblingCommand: SiblingCommand,
      ) {
        super();
      }
      private renderHelp() {
        expect(this.loud).toBe(true);
        const usage = this.cli.usage(this, { prefix: "HELP " });
        const classUsage = this.cli.usage(this.constructor, { detailed: true });
        const definition = this.cli.definition(this.constructor);
        const error = this.cli.error(new UsageError("Invalid greeting"), {
          command: this,
        });
        expect(usage).toContain("HELP nb helpers");
        expect(classUsage).toContain("Render command help.");
        expect(definition?.description?.trim()).toBe("Render command help.");
        expect(error).toContain("nb helpers");
        expect(this.cli.usage()).toContain("helpers");
        expect(this.cli.usage(null)).toContain("helpers");
        expect(this.cli.definition(Builtins.HelpCommand)).toBeNull();
        expect(this.cli.usage(Builtins.HelpCommand)).toContain("nb -h");
        expect(this.cli.usage(SiblingCommand)).toContain("nb sibling");
        expect(this.cli.usage(this.siblingCommand)).toContain("nb sibling");
        expect(this.cli.definition(SiblingCommand)?.description?.trim()).toBe(
          "Sibling command.",
        );
        expect(
          this.cli.error(new UsageError("Sibling failure"), {
            command: this.siblingCommand,
          }),
        ).toContain("nb sibling");
        expect(this.cli.definitions()).toHaveLength(2);
        this.context.stdout.write(
          this.greetingService.format("helpers", this.loud),
        );
      }
      async execute() {
        this.renderHelp();
        await Promise.resolve();
      }
      async catch(error: Error) {
        expect(error.message).toContain("Invalid option schema");
        this.renderHelp();
        await Promise.resolve();
      }
    }
    @Module({
      imports: [CommandModule],
      providers: [GreetingService, HelperCommand, SiblingCommand],
    })
    class AppModule {}
    const output = capture();
    const exitCode = await CommandFactory.run(AppModule, {
      args: ["helpers", "--loud"],
      enableColors: false,
      context: output,
    });
    expect(exitCode, output.output()).toBe(0);
    expect(output.output()).toBe("HELPERS");
    expect(events).toEqual(["closed"]);
  },
);

it.each([false, true])(
  "restores command state after a nested invocation fails: %s",
  async (fails) => {
    const innerOutput = capture();
    @Command({ paths: [["forward"], ["alias"]] })
    class ForwardCommand extends BaseCommand {
      name = Option.String({ required: true });
      loud = Option.Boolean("--loud", false);
      async execute() {
        if (this.name === "outer") {
          const parentCli = this.cli;
          const parentContext = this.context;
          const parentTokens = this.tokens;
          this.name = "outer-mutated";
          const exitCode = await this.cli.run(
            ["alias", "inner", "--loud"],
            innerOutput,
          );
          expect(exitCode).toBe(fails ? 1 : 0);
          expect(this.name).toBe("outer-mutated");
          expect(this.loud).toBe(false);
          expect(this.path).toEqual(["forward"]);
          expect(this.cli).toBe(parentCli);
          expect(this.context).toBe(parentContext);
          expect(this.tokens).toBe(parentTokens);
          this.context.stdout.write(this.name);
        } else {
          expect(this.name).toBe("inner");
          expect(this.loud).toBe(true);
          this.context.stdout.write("INNER");
          if (fails) {
            throw new UsageError("Nested failure");
          }
        }
      }
    }
    @Module({ imports: [CommandModule], providers: [ForwardCommand] })
    class AppModule {}
    const output = capture();
    const exitCode = await CommandFactory.run(AppModule, {
      args: ["forward", "outer"],
      context: output,
      enableColors: false,
    });
    expect(exitCode, output.output()).toBe(0);
    expect(output.output()).toBe("outer-mutated");
    expect(innerOutput.output()).toContain("INNER");
  },
);
