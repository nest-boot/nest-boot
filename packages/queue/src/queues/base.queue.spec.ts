import {
  Inject,
  Injectable,
  type ModuleMetadata,
  Optional,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { BaseQueue, Queue, QueueManager, QueueModule } from "../index.js";

vi.mock("bullmq", async (original) => {
  const actual = await original<typeof import("bullmq")>();
  const { EventEmitter } = await import("node:events");
  return {
    ...actual,
    QueueEvents: class extends EventEmitter {
      close = vi.fn().mockResolvedValue(undefined);
      run = vi.fn().mockResolvedValue(undefined);
      waitUntilReady = vi.fn().mockResolvedValue(undefined);
    },
    Queue: class extends EventEmitter {
      close = vi.fn().mockResolvedValue(undefined);
      constructor(
        readonly name: string,
        readonly opts: object,
      ) {
        super();
      }
    },
  };
});

it("supports direct construction with empty default connection or explicit options", async () => {
  @Queue("email")
  class EmailQueue extends BaseQueue {}
  const defaultQueue = new EmailQueue();
  const customQueue = new EmailQueue({
    connection: { host: "localhost", port: 6381, db: 2 },
    prefix: "custom-prefix",
  });
  try {
    for (const method of ["add", "addBulk", "upsertJobScheduler"]) {
      expect(defaultQueue).not.toHaveProperty(method);
    }
    expect(defaultQueue.opts.connection).toEqual({});
    expect(customQueue.opts).toMatchObject({
      connection: { host: "localhost", port: 6381, db: 2 },
      prefix: "custom-prefix",
    });
  } finally {
    await defaultQueue.close();
    await customQueue.close();
  }
});

it("requires every concrete queue to declare its own name", () => {
  class Undeclared extends BaseQueue {}
  @Queue("parent")
  class Parent extends BaseQueue {}
  class Child extends Parent {}
  expect(() => new Undeclared()).toThrow("@Queue()");
  expect(() => new Child()).toThrow("@Queue()");
});

it("derives omitted names by stripping the Queue suffix and converting to kebab-case", async () => {
  @Queue()
  class EmailQueue extends BaseQueue {}
  @Queue()
  class JobQueue extends BaseQueue {}
  @Queue()
  class HTTPQueue extends BaseQueue {}
  @Queue("custom-name")
  class CustomQueue extends BaseQueue {}
  const queues = [
    new EmailQueue(),
    new JobQueue(),
    new HTTPQueue(),
    new CustomQueue(),
  ];
  try {
    expect(queues.map((queue) => queue.name)).toEqual([
      "email",
      "job",
      "http",
      "custom-name",
    ]);
  } finally {
    await Promise.all(queues.map((queue) => queue.close()));
  }
});

describe("Nest DI registration", () => {
  /**
   * Creates a quiet testing module for queue DI unit tests.
   * @param metadata - Module metadata under test.
   * @returns Configured testing module builder.
   */
  function createTestingModule(metadata: ModuleMetadata) {
    return Test.createTestingModule(metadata).setLogger({
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    });
  }

  it("uses a static declaration and constructor settings, and reuses the injected queue", async () => {
    @Queue("email")
    class EmailQueue extends BaseQueue {
      constructor() {
        super({
          connection: { host: "redis" },
          defaultJobOptions: { attempts: 3 },
        });
      }
    }
    @Injectable()
    class Sender {
      constructor(readonly emailQueue: EmailQueue) {}
    }
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [
        EmailQueue,
        Sender,
        { provide: "alias", useExisting: EmailQueue },
      ],
    }).compile();
    const close = vi.spyOn(app.get(EmailQueue), "close");
    try {
      await app.init();
      const queue = app.get(EmailQueue);
      expect(app.get(Sender).emailQueue).toBe(queue);
      expect(queue.name).toBe("email");
      expect(queue.opts).toMatchObject({
        connection: { host: "redis" },
        defaultJobOptions: { attempts: 3 },
      });
    } finally {
      await app.close();
    }
    expect(close).toHaveBeenCalledOnce();
  });

  it("discovers singleton queues once and passes the validated list to event synchronization", async () => {
    @Queue("public")
    class PublicQueue extends BaseQueue {}
    @Queue("internal")
    class InternalQueue extends BaseQueue {}
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [
        {
          provide: PublicQueue,
          inject: [ModuleRef],
          useFactory: async (ref: ModuleRef) => await ref.create(PublicQueue),
        },
        { provide: "alias", useExisting: PublicQueue },
        InternalQueue,
      ],
    }).compile();
    try {
      await app.init();
      const queues = app.get(QueueManager).getQueues();
      expect(queues).toHaveLength(2);
      expect(queues).toEqual(
        expect.arrayContaining([app.get(PublicQueue), app.get(InternalQueue)]),
      );
      expect(queues.every((queue) => queue.queueEvents)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("preserves normal inherited DI and optional business dependencies", async () => {
    @Injectable()
    class Settings {
      attempts = 7;
    }
    @Queue("custom")
    class Custom extends BaseQueue {
      constructor(
        readonly settings: Settings,
        @Optional()
        @Inject("missing")
        readonly missing?: string,
      ) {
        super({ defaultJobOptions: { attempts: settings.attempts } });
      }
    }
    @Queue("inherited")
    class Inherited extends Custom {
      constructor(
        settings: Settings,
        @Optional()
        @Inject("missing")
        missing?: string,
      ) {
        super(settings, missing);
      }
    }
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [Settings, Custom, Inherited],
    }).compile();
    try {
      await app.init();
      expect(app.get(Inherited).settings).toBe(app.get(Settings));
      expect(app.get(Inherited).missing).toBeUndefined();
      expect(app.get(Inherited).opts.defaultJobOptions).toEqual({
        attempts: 7,
      });
      expect(app.get(Inherited).name).toBe("inherited");
    } finally {
      await app.close();
    }
  });

  it("rejects conflicting queue declarations", async () => {
    @Queue("duplicate")
    class First extends BaseQueue {}
    @Queue("duplicate")
    class Second extends BaseQueue {}
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [First, Second],
    }).compile();
    try {
      await expect(app.init()).rejects.toThrow("multiple providers");
    } finally {
      await app.close().catch(() => undefined);
    }
  });
});
