import "reflect-metadata";

import { subject } from "@casl/ability";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, Get } from "@nestjs/common";
import { firstValueFrom, of } from "rxjs";

import { AuthAbility } from "../auth.ability.js";
import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import { PostAuthorize } from "./post-authorize.decorator.js";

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
  ) {}
}

describe("PostAuthorize", () => {
  it("passes through null and undefined results without throwing ForbiddenException", async () => {
    class OrderService {
      @PostAuthorize("read")
      findSyncNull(): Order | null {
        return null;
      }

      @PostAuthorize("read")
      findSyncUndefined(): Order | undefined {
        return undefined;
      }

      @PostAuthorize("read")
      findAsyncNull(): Promise<Order | null> {
        return Promise.resolve(null);
      }

      @PostAuthorize("read")
      findAsyncUndefined(): Promise<Order | undefined> {
        return Promise.resolve(undefined);
      }
    }

    const service = new OrderService();
    const emptyAbility = new AuthAbility([]);

    await runWithAbility(emptyAbility, async () => {
      expect(service.findSyncNull()).toBeNull();
      expect(service.findSyncUndefined()).toBeUndefined();
      await expect(service.findAsyncNull()).resolves.toBeNull();
      await expect(service.findAsyncUndefined()).resolves.toBeUndefined();
    });
  });

  it("enforces entity ownership checks in shorthand and fails closed on untagged plain objects", async () => {
    class OrderService {
      @PostAuthorize("read")
      getSyncEntity(ownerId: string): Order {
        return new Order("o-1", ownerId);
      }

      @PostAuthorize("read")
      async getAsyncEntity(ownerId: string): Promise<Order> {
        return await Promise.resolve(new Order("o-2", ownerId));
      }

      @PostAuthorize("read")
      getPlain(ownerId: string): { id: string; ownerId: string } {
        return { id: "o-3", ownerId };
      }

      @PostAuthorize("read")
      getTaggedPlain(ownerId: string): { id: string; ownerId: string } {
        return subject("Order", { id: "o-3b", ownerId });
      }

      // @ts-expect-error testing runtime fail-closed guard for arrays
      @PostAuthorize("read")
      getArray(ownerId: string): Order[] {
        return [new Order("o-arr", ownerId)];
      }

      @PostAuthorize(({ ability }, result: { id: string; ownerId: string }) =>
        ability.can("read", subject("Order", { ...result }), "secret"),
      )
      getPlainWithPredicate(ownerId: string): { id: string; ownerId: string } {
        return { id: "o-4", ownerId };
      }
    }

    const service = new OrderService();
    const ability = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
      {
        action: "read",
        subject: "Order",
        fields: ["secret"],
        conditions: { ownerId: "user-1" },
      },
    ]);

    await runWithAbility(ability, async () => {
      const ownSync = service.getSyncEntity("user-1");
      expect(ownSync).toBeInstanceOf(Order);
      expect(ownSync).not.toBeInstanceOf(Promise);
      expect(() => service.getSyncEntity("user-2")).toThrow(ForbiddenException);

      await expect(service.getAsyncEntity("user-1")).resolves.toMatchObject({
        id: "o-2",
        ownerId: "user-1",
      });
      await expect(service.getAsyncEntity("user-2")).rejects.toThrow(
        ForbiddenException,
      );

      // Untagged plain object and arrays fail closed.
      expect(() => service.getPlain("user-1")).toThrow(ForbiddenException);
      expect(() => service.getArray("user-1")).toThrow(ForbiddenException);

      // Explicit predicate handles plain objects and field-level checks cleanly.
      expect(service.getPlainWithPredicate("user-1")).toEqual({
        id: "o-4",
        ownerId: "user-1",
      });
      expect(() => service.getPlainWithPredicate("user-2")).toThrow(
        ForbiddenException,
      );
    });

    // Even with `manage:all` + `cannot:Order`, arrays and untagged plain objects fail closed.
    const superadminWithDenial = new AuthAbility([
      { action: "manage", subject: "all" },
      {
        action: "read",
        subject: Order,
        conditions: { ownerId: "user-2" },
        inverted: true,
      },
      {
        action: "read",
        subject: "Order",
        conditions: { ownerId: "user-2" },
        inverted: true,
      },
    ]);
    await runWithAbility(superadminWithDenial, () => {
      expect(() => service.getPlain("user-2")).toThrow(ForbiddenException);
      expect(() => service.getArray("user-2")).toThrow(ForbiddenException);
      expect(service.getTaggedPlain("user-1")).toMatchObject({ id: "o-3b" });
      expect(() => service.getTaggedPlain("user-2")).toThrow(
        ForbiddenException,
      );
    });
  });

  it("supports custom synchronous and asynchronous predicates with instance context, result, and args", async () => {
    class OrderService {
      readonly tenantId = "tenant-a";

      @PostAuthorize(
        (
          { ability, instance }: AuthPredicateContext<OrderService>,
          result: Order | null,
          expectedTenant: string,
        ) => {
          if (!result) {
            return true;
          }
          return (
            instance.tenantId === expectedTenant && ability.can("read", result)
          );
        },
      )
      findSync(expectedTenant: string, ownerId: string): Order | null {
        return new Order("o-1", ownerId);
      }

      @PostAuthorize(
        async (
          { ability, instance }: AuthPredicateContext<OrderService>,
          result: Order | null,
          expectedTenant: string,
        ) => {
          await Promise.resolve();
          if (!result) {
            return true;
          }
          return (
            instance.tenantId === expectedTenant && ability.can("read", result)
          );
        },
      )
      async findAsync(
        expectedTenant: string,
        ownerId: string,
      ): Promise<Order | null> {
        return await Promise.resolve(new Order("o-2", ownerId));
      }
    }

    const service = new OrderService();
    const ability = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
    ]);

    await runWithAbility(ability, async () => {
      const syncOrder = service.findSync("tenant-a", "user-1");
      expect(syncOrder).toBeInstanceOf(Order);
      expect(syncOrder).not.toBeInstanceOf(Promise);

      expect(() => service.findSync("tenant-b", "user-1")).toThrow(
        ForbiddenException,
      );
      expect(() => service.findSync("tenant-a", "user-2")).toThrow(
        ForbiddenException,
      );

      await expect(
        service.findAsync("tenant-a", "user-1"),
      ).resolves.toMatchObject({ id: "o-2" });
      await expect(service.findAsync("tenant-a", "user-2")).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  it("fails closed synchronously before executing the method when called outside any auth context", async () => {
    const executed = vi.fn();

    class OrderService {
      @PostAuthorize("read")
      findNull(): Order | null {
        executed();
        return null;
      }

      @PostAuthorize("read")
      async findNullAsync(): Promise<Order | null> {
        executed();
        return await Promise.resolve(null);
      }

      @PostAuthorize("read")
      findNullPromise(): Promise<Order | null> {
        executed();
        return Promise.resolve(null);
      }

      @PostAuthorize(({ ability }, result: Order | null) =>
        result ? ability.can("read", result) : true,
      )
      findCustom(): Order | null {
        executed();
        return null;
      }

      @PostAuthorize(({ ability }, result: Order | null) =>
        result ? ability.can("read", result) : true,
      )
      async findCustomAsync(): Promise<Order | null> {
        executed();
        return await Promise.resolve(null);
      }
    }

    const service = new OrderService();
    expect(() => service.findNull()).toThrow(ForbiddenException);
    expect(() => service.findCustom()).toThrow(ForbiddenException);
    await expect(service.findNullAsync()).rejects.toThrow(ForbiddenException);
    await expect(service.findNullPromise()).rejects.toThrow(ForbiddenException);
    await expect(service.findCustomAsync()).rejects.toThrow(ForbiddenException);
    expect(executed).not.toHaveBeenCalled();
  });

  it("preserves method name and Reflect metadata regardless of decorator order", () => {
    class ProbeController {
      @PostAuthorize("read")
      @Get("above")
      above(): Order {
        return new Order("1", "u-1");
      }

      @Get("below")
      @PostAuthorize("read")
      below(): Order {
        return new Order("2", "u-1");
      }
    }

    expect(ProbeController.prototype.above.name).toBe("above");
    expect(ProbeController.prototype.below.name).toBe("below");
    expect(Reflect.getMetadata("path", ProbeController.prototype.above)).toBe(
      "above",
    );
    expect(Reflect.getMetadata("path", ProbeController.prototype.below)).toBe(
      "below",
    );
  });

  it("rejects empty actions and non-method targets", () => {
    expect(() => PostAuthorize("")).toThrow(TypeError);
    expect(() => {
      const decorator = PostAuthorize("read") as (
        target: object,
        key: string,
        descriptor: PropertyDescriptor,
      ) => PropertyDescriptor;
      decorator({}, "prop", { value: 123 });
    }).toThrow(TypeError);
  });

  it("rejects non-object scalar results at runtime in entity shorthand", async () => {
    class ScalarService {
      @(PostAuthorize("read") as MethodDecorator)
      getScalar(): string {
        return "secret-value";
      }
    }

    const service = new ScalarService();
    const conditionalAbility = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
    ]);

    await runWithAbility(conditionalAbility, () => {
      expect(() => service.getScalar()).toThrow(ForbiddenException);
    });
  });

  it("authorizes emitted values from RxJS Observable handlers", async () => {
    class ObservableOrderController {
      @PostAuthorize("read")
      getOne(ownerId: string) {
        return of(new Order("o-1", ownerId));
      }

      @PostAuthorize(async ({ ability }, order: Order) => {
        await Promise.resolve();
        return ability.can("read", order);
      })
      getOneAsync(ownerId: string) {
        return of(new Order("o-2", ownerId));
      }
    }

    const controller = new ObservableOrderController();
    const ability = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
    ]);

    await runWithAbility(ability, async () => {
      await expect(
        firstValueFrom(controller.getOne("user-1")),
      ).resolves.toMatchObject({ id: "o-1" });
      await expect(firstValueFrom(controller.getOne("user-2"))).rejects.toThrow(
        ForbiddenException,
      );

      await expect(
        firstValueFrom(controller.getOneAsync("user-1")),
      ).resolves.toMatchObject({ id: "o-2" });
      await expect(
        firstValueFrom(controller.getOneAsync("user-2")),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  it("rejects empty or whitespace-only shorthand actions", () => {
    expect(() => PostAuthorize("")).toThrow(TypeError);
    expect(() => PostAuthorize("   ")).toThrow(TypeError);
  });
});
