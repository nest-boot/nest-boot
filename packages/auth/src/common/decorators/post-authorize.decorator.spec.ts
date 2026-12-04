import "reflect-metadata";

import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, Get } from "@nestjs/common";
import { firstValueFrom, of } from "rxjs";

import { AuthAbility } from "../auth.ability.js";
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
      @PostAuthorize("read", "Order")
      findSyncNull(): Order | null {
        return null;
      }

      @PostAuthorize("read", "Order")
      findSyncUndefined(): Order | undefined {
        return undefined;
      }

      @PostAuthorize("read", "Order")
      findAsyncNull(): Promise<Order | null> {
        return Promise.resolve(null);
      }

      @PostAuthorize("read", "Order")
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

  it("enforces entity ownership checks for plain objects, class instances, and frozen objects", async () => {
    class OrderService {
      @PostAuthorize("read", "Order")
      getPlain(ownerId: string): { id: string; ownerId: string } {
        return { id: "o-1", ownerId };
      }

      @PostAuthorize("read", "Order")
      getFrozen(ownerId: string): Readonly<{ id: string; ownerId: string }> {
        return Object.freeze({ id: "o-2", ownerId });
      }

      @PostAuthorize("read", Order)
      async getEntity(ownerId: string): Promise<Order> {
        return await Promise.resolve(new Order("o-3", ownerId));
      }

      @PostAuthorize("read", Order)
      getPlainForClass(ownerId: string): { id: string; ownerId: string } {
        return { id: "o-4", ownerId };
      }

      @PostAuthorize("read", Order, "secret")
      getWithField(ownerId: string): Order {
        return new Order("o-5", ownerId);
      }
    }

    const service = new OrderService();
    const ability = new AuthAbility([
      { action: "read", subject: "Order", conditions: { ownerId: "user-1" } },
      {
        action: "read",
        subject: Order,
        fields: ["secret"],
        conditions: { ownerId: "user-1" },
      },
    ]);

    await runWithAbility(ability, async () => {
      const ownPlain = service.getPlain("user-1");
      expect(ownPlain).toEqual({ id: "o-1", ownerId: "user-1" });
      expect(ownPlain).not.toBeInstanceOf(Promise);
      expect(() => service.getPlain("user-2")).toThrow(ForbiddenException);

      expect(service.getFrozen("user-1")).toEqual({
        id: "o-2",
        ownerId: "user-1",
      });
      expect(() => service.getFrozen("user-2")).toThrow(ForbiddenException);

      await expect(service.getEntity("user-1")).resolves.toMatchObject({
        id: "o-3",
        ownerId: "user-1",
      });
      await expect(service.getEntity("user-2")).rejects.toThrow(
        ForbiddenException,
      );

      expect(service.getPlainForClass("user-1")).toEqual({
        id: "o-4",
        ownerId: "user-1",
      });
      expect(() => service.getPlainForClass("user-2")).toThrow(
        ForbiddenException,
      );

      expect(service.getWithField("user-1")).toBeInstanceOf(Order);
      expect(() => service.getWithField("user-2")).toThrow(ForbiddenException);
    });
  });

  it("supports custom synchronous and asynchronous predicates with result, args, and this", async () => {
    class OrderService {
      readonly tenantId = "tenant-a";

      @PostAuthorize(function (
        this: OrderService,
        ability,
        result: Order | null,
        expectedTenant: string,
      ) {
        if (!result) {
          return true;
        }
        return this.tenantId === expectedTenant && ability.can("read", result);
      })
      findSync(expectedTenant: string, ownerId: string): Order | null {
        return new Order("o-1", ownerId);
      }

      @PostAuthorize(async function (
        this: OrderService,
        ability,
        result: Order | null,
        expectedTenant: string,
      ) {
        await Promise.resolve();
        if (!result) {
          return true;
        }
        return this.tenantId === expectedTenant && ability.can("read", result);
      })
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
      @PostAuthorize("read", "Order")
      findNull(): Order | null {
        executed();
        return null;
      }

      @PostAuthorize("read", "Order")
      async findNullAsync(): Promise<Order | null> {
        executed();
        return await Promise.resolve(null);
      }

      @PostAuthorize((ability, result: Order | null) =>
        result ? ability.can("read", result) : true,
      )
      findCustom(): Order | null {
        executed();
        return null;
      }

      @PostAuthorize((ability, result: Order | null) =>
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
    await expect(service.findCustomAsync()).rejects.toThrow(ForbiddenException);
    expect(executed).not.toHaveBeenCalled();
  });

  it("preserves method name and Reflect metadata regardless of decorator order", () => {
    class ProbeController {
      @PostAuthorize("read", "Order")
      @Get("above")
      above(): Order {
        return new Order("1", "u-1");
      }

      @Get("below")
      @PostAuthorize("read", "Order")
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

  it("rejects invalid subject types and non-method targets", () => {
    expect(() => PostAuthorize("read", "" as unknown as string)).toThrow(
      TypeError,
    );
    expect(() => {
      const decorator = PostAuthorize("read", "Order");
      decorator({}, "prop", { value: 123 });
    }).toThrow(TypeError);
  });

  it("rejects non-object scalar results in entity shorthand", async () => {
    class ScalarService {
      @PostAuthorize("read", Order)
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

  it("evaluates subclass instances under the declared class and does not mutate returned objects", async () => {
    class SpecialOrder extends Order {}

    class OrderService {
      @PostAuthorize("read", Order)
      getSpecial(ownerId: string): Order {
        return new SpecialOrder("s-1", ownerId);
      }

      @PostAuthorize("read", "Order")
      getSharedPlain(record: { id: string; ownerId: string }) {
        return record;
      }
    }

    const service = new OrderService();

    // Grant only SpecialOrder, NOT Order -> @PostAuthorize("read", Order) must reject.
    const specialOnly = new AuthAbility([
      {
        action: "read",
        subject: SpecialOrder,
        conditions: { ownerId: "user-1" },
      },
    ]);
    await runWithAbility(specialOnly, () => {
      expect(() => service.getSpecial("user-1")).toThrow(ForbiddenException);
    });

    // Grant Order -> passes and returns the original subclass instance.
    const orderAbility = new AuthAbility([
      { action: "read", subject: Order, conditions: { ownerId: "user-1" } },
      { action: "read", subject: "Order", conditions: { ownerId: "user-1" } },
    ]);
    await runWithAbility(orderAbility, () => {
      expect(service.getSpecial("user-1")).toBeInstanceOf(SpecialOrder);

      const allowedRecord = { id: "r-1", ownerId: "user-1" };
      expect(service.getSharedPlain(allowedRecord)).toBe(allowedRecord);
      expect("__caslSubjectType__" in allowedRecord).toBe(false);

      const deniedRecord = { id: "r-2", ownerId: "user-2" };
      expect(() => service.getSharedPlain(deniedRecord)).toThrow(
        ForbiddenException,
      );
      expect("__caslSubjectType__" in deniedRecord).toBe(false);
    });
  });

  it("authorizes emitted values from RxJS Observable handlers", async () => {
    class ObservableOrderController {
      @PostAuthorize("read", Order)
      getOne(ownerId: string) {
        return of(new Order("o-1", ownerId));
      }

      @PostAuthorize(async (ability, order: Order) => {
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
});
