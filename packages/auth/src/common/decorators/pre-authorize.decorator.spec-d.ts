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

  @PreAuthorize((ability, id: string) => ability.can("read", id))
  matchingSingleArg(id: string): Promise<Order | null> {
    return Promise.resolve({ id });
  }

  @PreAuthorize((ability, id: string) => ability.can("read", id))
  matchingPrefixArg(id: string, _reason: string): Promise<string> {
    return Promise.resolve(id);
  }

  @PreAuthorize(async function (this: ValidOrderService, ability, id: string) {
    return (
      (await Promise.resolve(this.helper.length > 0)) && ability.can("read", id)
    );
  })
  matchingThisAndArg(id: string): Promise<string> {
    return Promise.resolve(id);
  }
}

export class InvalidOrderService {
  // @ts-expect-error predicate arg type (number) does not match method param (string)
  @PreAuthorize((ability, id: number) => ability.can("read", String(id)))
  mismatchedParamType(id: string): string {
    return id;
  }

  // @ts-expect-error predicate expects more arguments than method declares
  @PreAuthorize((ability, id: string, extra: number) =>
    ability.can("read", `${id}:${extra}`),
  )
  tooManyPredicateArgs(id: string): string {
    return id;
  }

  // @ts-expect-error predicate `this` type does not match target class
  @PreAuthorize(function (this: OtherService, ability, id: string) {
    return this.otherFlag && ability.can("read", id);
  })
  mismatchedThisType(id: string): string {
    return id;
  }

  // @ts-expect-error async predicate cannot decorate a synchronous method
  @PreAuthorize(
    async (ability, id: string) =>
      await Promise.resolve(ability.can("read", id)),
  )
  asyncPredicateOnSyncMethod(id: string): string {
    return id;
  }
}
