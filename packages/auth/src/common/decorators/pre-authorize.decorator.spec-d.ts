import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";
import { PreAuthorize } from "./pre-authorize.decorator.js";

class Order {
  id!: string;
}

class OtherService {
  otherFlag = true;
}

export class ValidOrderService {
  readonly helper = "ok";

  @PreAuthorize("read", "Order")
  shorthandString(id: string): string {
    return id;
  }

  @PreAuthorize("read", Order, "id")
  shorthandClass(id: string): string {
    return id;
  }

  @PreAuthorize(({ ability }, id: string) => ability.can("read", id))
  matchingSingleArg(id: string): Promise<Order | null> {
    return Promise.resolve({ id });
  }

  @PreAuthorize(({ ability }, id: string) => ability.can("read", id))
  matchingPrefixArg(id: string, _reason: string): Promise<string> {
    return Promise.resolve(id);
  }

  @PreAuthorize(
    async (
      { ability, instance }: AuthPredicateContext<ValidOrderService>,
      id: string,
    ) =>
      (await Promise.resolve(instance.helper.length > 0)) &&
      ability.can("read", id),
  )
  matchingInstanceAndArg(id: string): Promise<string> {
    return Promise.resolve(id);
  }
}

export class InvalidOrderService {
  // @ts-expect-error predicate arg type (number) does not match method param (string)
  @PreAuthorize(({ ability }, id: number) => ability.can("read", String(id)))
  mismatchedParamType(id: string): string {
    return id;
  }

  // @ts-expect-error predicate expects more arguments than method declares
  @PreAuthorize(({ ability }, id: string, extra: number) =>
    ability.can("read", `${id}:${extra}`),
  )
  tooManyPredicateArgs(id: string): string {
    return id;
  }

  // @ts-expect-error predicate `instance` type does not match target class
  @PreAuthorize(
    ({ ability, instance }: AuthPredicateContext<OtherService>, id: string) =>
      instance.otherFlag && ability.can("read", id),
  )
  mismatchedInstanceType(id: string): string {
    return id;
  }

  // @ts-expect-error async predicate cannot decorate a synchronous method
  @PreAuthorize(
    async ({ ability }, id: string) =>
      await Promise.resolve(ability.can("read", id)),
  )
  asyncPredicateOnSyncMethod(id: string): string {
    return id;
  }
}

// @ts-expect-error @PreAuthorize can only decorate methods, not classes
@PreAuthorize("read", Order)
export class InvalidClassDecoratedService {}
