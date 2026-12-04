import "reflect-metadata";

import {
  Field,
  GraphQLModule,
  ID,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { AuthAbility } from "../auth.ability.js";
import { PRE_AUTHORIZE_METADATA } from "../constants/pre-authorize.constants.js";
import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import { PostAuthorize } from "./post-authorize.decorator.js";
import { PreAuthorize } from "./pre-authorize.decorator.js";

/**
 * Runs a test callback inside a `RequestContext` bound to the given ability.
 * @param ability - Explicit ability to bind.
 * @param callback - Test callback to run.
 * @returns Callback result.
 */
async function runWithAbility<T>(
  ability: AuthAbility,
  callback: () => T | Promise<T>,
): Promise<T> {
  return await RequestContext.run(
    (ctx) => {
      ctx.set(AuthAbility, ability);
      return callback();
    },
    RequestContext.isActive() ? undefined : { type: "test" },
  );
}

class Order {
  constructor(
    readonly id: string,
    readonly ownerId: string,
    readonly secret = "classified",
  ) {}
}

/** Minimal microtask-batching DataLoader matching standard `dataloader` scheduling. */
class MiniDataLoader<K, V> {
  private readonly cache = new Map<K, Promise<V>>();
  private queue: {
    key: K;
    resolve: (value: V) => void;
    reject: (reason?: unknown) => void;
  }[] = [];

  constructor(
    private readonly batchLoadFn: (keys: readonly K[]) => Promise<V[]>,
  ) {}

  load(key: K): Promise<V> {
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const promise = new Promise<V>((resolve, reject) => {
      const shouldSchedule = this.queue.length === 0;
      this.queue.push({ key, resolve, reject });
      if (shouldSchedule) {
        // Schedule dispatch on the next microtask, matching DataLoader's default batch window.
        void Promise.resolve().then(() => this.dispatch());
      }
    });

    this.cache.set(key, promise);
    return promise;
  }

  private async dispatch(): Promise<void> {
    const batch = this.queue;
    this.queue = [];
    try {
      const values = await this.batchLoadFn(batch.map((item) => item.key));
      batch.forEach((item, index) => {
        item.resolve(values[index]);
      });
    } catch (error) {
      batch.forEach((item) => {
        item.reject(error);
      });
    }
  }
}

describe("PreAuthorize", () => {
  it("enforces synchronous shorthand checks with zero microtasks and rejects unauthorized calls", async () => {
    const executed = vi.fn();

    class OrderService {
      @PreAuthorize("read", "Order")
      getSummary(id: string): string {
        executed(id);
        return `order:${id}`;
      }

      @PreAuthorize("read", Order, "secret")
      getSecret(id: string): string {
        return `secret:${id}`;
      }
    }

    const service = new OrderService();

    const allowedAbility = new AuthAbility([
      { action: "read", subject: "Order" },
      { action: "read", subject: Order, fields: ["secret"] },
    ]);
    await runWithAbility(allowedAbility, () => {
      const syncResult = service.getSummary("o-1");
      expect(syncResult).toBe("order:o-1");
      expect(syncResult).not.toBeInstanceOf(Promise);
      expect(executed).toHaveBeenCalledWith("o-1");
      expect(service.getSecret("o-1")).toBe("secret:o-1");
    });

    const deniedAbility = new AuthAbility([
      { action: "read", subject: Order, fields: ["id"] },
    ]);
    await runWithAbility(deniedAbility, () => {
      expect(() => service.getSummary("o-2")).toThrow(ForbiddenException);
      expect(() => service.getSecret("o-2")).toThrow(ForbiddenException);
    });
    expect(executed).toHaveBeenCalledTimes(1);
  });

  it("fails closed with ForbiddenException when called outside any auth context", async () => {
    const executed = vi.fn();

    class SecureService {
      @PreAuthorize("read", "Order")
      shorthand(): string {
        executed();
        return "ok";
      }

      @PreAuthorize("read", "Order")
      async asyncShorthand(): Promise<string> {
        executed();
        return await Promise.resolve("ok");
      }

      @PreAuthorize(({ ability }) => ability.can("read", "Order"))
      syncPredicate(): string {
        executed();
        return "ok";
      }

      @PreAuthorize(async ({ ability }) => {
        await Promise.resolve();
        return ability.can("read", "Order");
      })
      async asyncPredicate(): Promise<string> {
        executed();
        return await Promise.resolve("ok");
      }
    }

    const service = new SecureService();
    expect(() => service.shorthand()).toThrow(ForbiddenException);
    expect(() => service.syncPredicate()).toThrow(ForbiddenException);
    await expect(service.asyncShorthand()).rejects.toThrow(ForbiddenException);
    await expect(service.asyncPredicate()).rejects.toThrow(ForbiddenException);
    expect(executed).not.toHaveBeenCalled();
  });

  it("supports synchronous and asynchronous predicates with instance context and DataLoader cache reuse", async () => {
    const batchLoadFn = vi.fn((ids: readonly string[]) =>
      Promise.resolve(
        ids.map((id) => new Order(id, id === "o-1" ? "user-1" : "user-2")),
      ),
    );

    class OrderService {
      readonly loader = new MiniDataLoader<string, Order>(batchLoadFn);

      @PreAuthorize(({ ability }, ownerId: string) =>
        ability.can("read", new Order("temp", ownerId)),
      )
      readSync(ownerId: string): string {
        return `owner:${ownerId}`;
      }

      @PreAuthorize(
        async (
          { ability, instance }: AuthPredicateContext<OrderService>,
          orderId: string,
        ) => {
          const order = await instance.loader.load(orderId);
          return ability.can("cancel", order);
        },
      )
      async cancel(orderId: string): Promise<Order> {
        return await this.loader.load(orderId);
      }
    }

    const service = new OrderService();
    const ability = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
      { action: "cancel", subject: Order, conditions: { ownerId: "user-1" } },
    ]);

    // Sync predicate fast-path returns non-Promise synchronously.
    await runWithAbility(ability, () => {
      const syncValue = service.readSync("user-1");
      expect(syncValue).toBe("owner:user-1");
      expect(syncValue).not.toBeInstanceOf(Promise);
      expect(() => service.readSync("user-2")).toThrow(ForbiddenException);
    });

    // Async predicate accesses `this.loader`, and method body hits DataLoader cache.
    const cancelled = await runWithAbility(ability, () =>
      service.cancel("o-1"),
    );
    expect(cancelled.id).toBe("o-1");
    expect(batchLoadFn).toHaveBeenCalledTimes(1);
    expect(batchLoadFn).toHaveBeenCalledWith(["o-1"]);

    await expect(
      runWithAbility(ability, () => service.cancel("o-2")),
    ).rejects.toThrow(ForbiddenException);
  });

  it("preserves DataLoader batching across 10 concurrent calls with @PreAuthorize + @PostAuthorize", async () => {
    const batchLoadFn = vi.fn((ids: readonly string[]) =>
      Promise.resolve(ids.map((id) => new Order(id, "user-1"))),
    );

    class OrderService {
      private readonly loader = new MiniDataLoader<string, Order | null>(
        batchLoadFn,
      );

      @PreAuthorize("read", Order)
      @PostAuthorize("read")
      findById(id: string): Promise<Order | null> {
        return this.loader.load(id);
      }
    }

    const service = new OrderService();
    const ability = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
    ]);

    const ids = Array.from({ length: 10 }, (_, i) => `order-${i + 1}`);
    const results = await runWithAbility(ability, () =>
      Promise.all(ids.map((id) => service.findById(id))),
    );

    expect(batchLoadFn).toHaveBeenCalledTimes(1);
    expect(batchLoadFn).toHaveBeenCalledWith(ids);
    expect(results.map((order) => order?.id)).toEqual(ids);
  });

  it("enforces authorization on both self-calls (this.method()) and cross-service calls", async () => {
    class InnerService {
      @PreAuthorize("delete", "Order")
      remove(id: string): string {
        return `removed:${id}`;
      }

      triggerSelf(id: string): string {
        return this.remove(id);
      }
    }

    class OuterService {
      constructor(private readonly inner: InnerService) {}

      delegate(id: string): string {
        return this.inner.remove(id);
      }
    }

    const inner = new InnerService();
    const outer = new OuterService(inner);

    const readOnly = new AuthAbility([{ action: "read", subject: "Order" }]);
    await runWithAbility(readOnly, () => {
      expect(() => inner.triggerSelf("o-1")).toThrow(ForbiddenException);
      expect(() => outer.delegate("o-1")).toThrow(ForbiddenException);
    });

    const admin = new AuthAbility([{ action: "delete", subject: "Order" }]);
    await runWithAbility(admin, () => {
      expect(inner.triggerSelf("o-1")).toBe("removed:o-1");
      expect(outer.delegate("o-1")).toBe("removed:o-1");
    });
  });

  it("preserves Reflect metadata and method names regardless of decorator order in NestJS HTTP and GraphQL", async () => {
    const CUSTOM_META = Symbol("CUSTOM_META");
    const CustomTag = (tag: string): MethodDecorator => {
      return (_target, _key, descriptor) => {
        Reflect.defineMetadata(CUSTOM_META, tag, descriptor.value as object);
      };
    };

    @ObjectType()
    class ProbeItem {
      @Field(() => ID)
      id!: string;
    }

    @Controller("probe")
    class ProbeController {
      @PreAuthorize("read", "Probe")
      @CustomTag("above")
      @Get("above")
      aboveRoute(): { position: string } {
        return { position: "above" };
      }

      @Get("below")
      @CustomTag("below")
      @PreAuthorize("read", "Probe")
      belowRoute(): { position: string } {
        return { position: "below" };
      }
    }

    @Resolver(() => ProbeItem)
    class ProbeResolver {
      @PreAuthorize("read", "Probe")
      @Query(() => ProbeItem)
      probeAbove(): ProbeItem {
        return { id: "above" };
      }

      @Query(() => ProbeItem)
      @PreAuthorize("read", "Probe")
      probeBelow(): ProbeItem {
        return { id: "below" };
      }

      @PreAuthorize("update", "Probe")
      @Mutation(() => Boolean)
      probeMutate(): boolean {
        return true;
      }

      @PreAuthorize("read", "Probe")
      @ResolveField(() => String)
      label(): string {
        return "ok";
      }
    }

    expect(ProbeController.prototype.aboveRoute.name).toBe("aboveRoute");
    expect(ProbeController.prototype.belowRoute.name).toBe("belowRoute");
    expect(
      Reflect.getMetadata("path", ProbeController.prototype.aboveRoute),
    ).toBe("above");
    expect(
      Reflect.getMetadata("path", ProbeController.prototype.belowRoute),
    ).toBe("below");
    expect(
      Reflect.getMetadata(CUSTOM_META, ProbeController.prototype.aboveRoute),
    ).toBe("above");
    expect(
      Reflect.getMetadata(CUSTOM_META, ProbeController.prototype.belowRoute),
    ).toBe("below");
    expect(
      Reflect.getMetadataKeys(ProbeController.prototype.aboveRoute),
    ).toEqual(expect.arrayContaining(["path", "method", CUSTOM_META]));
    expect(
      Reflect.getMetadataKeys(ProbeController.prototype.belowRoute),
    ).toEqual(expect.arrayContaining(["path", "method", CUSTOM_META]));

    expect(ProbeResolver.prototype.probeAbove.name).toBe("probeAbove");
    expect(ProbeResolver.prototype.probeBelow.name).toBe("probeBelow");
    expect(ProbeResolver.prototype.label.name).toBe("label");

    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
      controllers: [ProbeController],
      providers: [ProbeResolver],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.listen(0);

    try {
      const url = await app.getUrl();

      // Without auth context, both HTTP routes fail closed with 403.
      expect((await fetch(`${url}/probe/above`)).status).toBe(403);
      expect((await fetch(`${url}/probe/below`)).status).toBe(403);

      // GraphQL schema registered both queries, mutation, and ResolveField.
      const gqlRes = await fetch(`${url}/graphql`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query:
            "{ __schema { queryType { fields { name } } mutationType { fields { name } } } }",
        }),
      });
      const schemaJson = (await gqlRes.json()) as {
        data: {
          __schema: {
            queryType: { fields: { name: string }[] };
            mutationType: { fields: { name: string }[] };
          };
        };
      };
      expect(
        schemaJson.data.__schema.queryType.fields.map((f) => f.name),
      ).toEqual(expect.arrayContaining(["probeAbove", "probeBelow"]));
      expect(
        schemaJson.data.__schema.mutationType.fields.map((f) => f.name),
      ).toEqual(expect.arrayContaining(["probeMutate"]));
    } finally {
      await app.close();
    }
  });

  it("supports class-level @PreAuthorize for NestJS controllers and metadata inspection without mutating parent classes", async () => {
    @Controller("base")
    class BaseController {
      @Get("ping")
      ping(): string {
        return "pong";
      }
    }

    @PreAuthorize("manage", "System")
    class ProtectedController extends BaseController {}

    @PreAuthorize("read", Order)
    @PreAuthorize("update", Order)
    @Injectable()
    class AnnotatedTool {
      execute(): string {
        return "done";
      }
    }

    expect(
      Reflect.getMetadata(PRE_AUTHORIZE_METADATA, ProtectedController),
    ).toEqual([{ action: "manage", subject: "System" }]);
    expect(
      Reflect.getMetadata(PRE_AUTHORIZE_METADATA, BaseController),
    ).toBeUndefined();
    expect(Reflect.getMetadata(PRE_AUTHORIZE_METADATA, AnnotatedTool)).toEqual([
      { action: "update", subject: Order },
      { action: "read", subject: Order },
    ]);

    // BaseController remains untouched, while ProtectedController enforces @PreAuthorize.
    const base = new BaseController();
    const child = new ProtectedController();
    expect(base.ping()).toBe("pong");
    expect(() => child.ping()).toThrow(ForbiddenException);
    expect(
      await runWithAbility(
        new AuthAbility([{ action: "manage", subject: "System" }]),
        () => child.ping(),
      ),
    ).toBe("pong");

    // Plain non-HTTP/GraphQL methods on AnnotatedTool are not wrapped by class-level @PreAuthorize.
    expect(new AnnotatedTool().execute()).toBe("done");
  });

  it("rejects invalid subject types and non-method targets", () => {
    expect(() => PreAuthorize("read", "" as unknown as string)).toThrow(
      TypeError,
    );
    expect(() => PreAuthorize("read", null as unknown as string)).toThrow(
      TypeError,
    );
    expect(() => {
      const decorator = PreAuthorize("read", "Order");
      decorator({}, "prop", { value: 123 });
    }).toThrow(TypeError);
  });

  it("enforces inherited class requirements on subclass overrides and fails closed if ability is cleared during async predicate", async () => {
    @PreAuthorize("read", "BaseResource")
    @Controller("base")
    class BaseProtectedController {
      @Get("a")
      routeA(): string {
        return "a";
      }
    }

    @PreAuthorize("update", "ChildResource")
    class ChildProtectedController extends BaseProtectedController {
      @Get("a")
      override routeA(): string {
        return "child-a";
      }
    }

    const child = new ChildProtectedController();
    const childOnlyAbility = new AuthAbility([
      { action: "update", subject: "ChildResource" },
    ]);
    await runWithAbility(childOnlyAbility, () => {
      expect(() => child.routeA()).toThrow(ForbiddenException);
    });

    const bothAbility = new AuthAbility([
      { action: "read", subject: "BaseResource" },
      { action: "update", subject: "ChildResource" },
    ]);
    await runWithAbility(bothAbility, () => {
      expect(child.routeA()).toBe("child-a");
    });

    class RevokingService {
      @PreAuthorize(async ({ ability }) => {
        const allowed = ability.can("read", "Order");
        await Promise.resolve();
        RequestContext.delete(AuthAbility);
        return allowed;
      })
      async run(): Promise<string> {
        return await Promise.resolve("should-not-run");
      }
    }

    const revoking = new RevokingService();
    await expect(
      runWithAbility(
        new AuthAbility([{ action: "read", subject: "Order" }]),
        () => revoking.run(),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
