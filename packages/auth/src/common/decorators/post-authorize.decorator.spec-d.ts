import type { Observable } from "rxjs";

import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import { PostAuthorize } from "./post-authorize.decorator.js";

class Order {
  id!: string;
  ownerId!: string;
}

class Invoice {
  invoiceNumber!: string;
}

class OtherService {
  otherFlag = true;
}

export class ValidPostOrderService {
  readonly tenantId = "tenant-1";

  @PostAuthorize("read")
  shorthandAsync(id: string): Promise<Order | null> {
    return Promise.resolve({ id, ownerId: "u-1" });
  }

  @PostAuthorize("read")
  shorthandSync(id: string): Order | undefined {
    return { id, ownerId: "u-1" };
  }

  @PostAuthorize("read")
  shorthandObservable(): Observable<Order | null> {
    return {} as Observable<Order | null>;
  }

  @PostAuthorize(({ ability }, order: Order | null, id: string) =>
    order ? order.id === id && ability.can("read", order) : true,
  )
  matchingAsyncResultAndArg(id: string): Promise<Order | null> {
    return Promise.resolve({ id, ownerId: "u-1" });
  }

  @PostAuthorize(
    (
      { ability, instance }: AuthPredicateContext<ValidPostOrderService>,
      order: Order,
    ) => instance.tenantId.length > 0 && ability.can("read", order),
  )
  matchingSyncResultAndInstance(): Order {
    return { id: "1", ownerId: "u-1" };
  }
}

export class InvalidPostOrderService {
  // @ts-expect-error shorthand @PostAuthorize cannot decorate a scalar-returning method
  @PostAuthorize("read")
  shorthandScalarReturn(): string {
    return "secret";
  }

  // @ts-expect-error shorthand @PostAuthorize cannot decorate an async scalar-returning method
  @PostAuthorize("read")
  shorthandAsyncScalarReturn(): Promise<number> {
    return Promise.resolve(42);
  }

  // @ts-expect-error shorthand @PostAuthorize cannot decorate an array-returning method
  @PostAuthorize("read")
  shorthandArrayReturn(): Order[] {
    return [];
  }

  // @ts-expect-error shorthand @PostAuthorize cannot decorate an async array-returning method
  @PostAuthorize("read")
  shorthandAsyncArrayReturn(): Promise<Order[]> {
    return Promise.resolve([]);
  }

  // @ts-expect-error shorthand @PostAuthorize cannot decorate an observable scalar-returning method
  @PostAuthorize("read")
  shorthandObservableScalarReturn(): Observable<number> {
    return {} as Observable<number>;
  }

  // @ts-expect-error predicate result type (Invoice) does not match method return type (Order)
  @PostAuthorize(({ ability }, invoice: Invoice) =>
    ability.can("read", invoice),
  )
  mismatchedReturnType(): Promise<Order> {
    return Promise.resolve({ id: "1", ownerId: "u-1" });
  }

  // @ts-expect-error predicate result type (Order) misses nullability of method return type (Order | null)
  @PostAuthorize(({ ability }, order: Order) => ability.can("read", order))
  missingNullableResult(): Promise<Order | null> {
    return Promise.resolve(null);
  }

  // @ts-expect-error predicate arg type (number) does not match method param (string)
  @PostAuthorize(({ ability }, order: Order | null, id: number) =>
    order ? ability.can("read", `${order.id}:${id}`) : true,
  )
  mismatchedArgType(id: string): Promise<Order | null> {
    return Promise.resolve({ id, ownerId: "u-1" });
  }

  // @ts-expect-error predicate `instance` type does not match target class
  @PostAuthorize(
    ({ ability, instance }: AuthPredicateContext<OtherService>, order: Order) =>
      instance.otherFlag && ability.can("read", order),
  )
  mismatchedInstanceType(): Order {
    return { id: "1", ownerId: "u-1" };
  }

  // @ts-expect-error async predicate cannot decorate a synchronous method
  @PostAuthorize(
    async ({ ability }, order: Order) =>
      await Promise.resolve(ability.can("read", order)),
  )
  asyncPredicateOnSyncMethod(): Order {
    return { id: "1", ownerId: "u-1" };
  }
}
