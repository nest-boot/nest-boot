import type { Cost, FieldCostInput, ListSize } from "@nest-boot/graphql";
import {
  getNamedType,
  getNullableType,
  GraphQLError,
  type GraphQLField,
  isCompositeType,
  isListType,
  isObjectType,
  TypeNameMetaFieldDef,
} from "graphql";

type Invocation = Pick<FieldCostInput, "field" | "args">;

type CompletedField = Invocation & {
  result: unknown;
};

/** @param message Public reason for rejecting the operation. */
function invalid(message: string): never {
  throw new GraphQLError(message, {
    extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
  });
}

/**
 * @param value A cost component or total.
 * @param label Name of the component in a validation error.
 * @returns Validated value before aggregation.
 */
function checked(value: unknown, label = "Field cost"): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    invalid(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

/**
 * @param size Sizing rules from the resolver declaration.
 * @param args Effective arguments before resolver execution.
 * @returns Number of items to reserve.
 */
function requestedSize(size: ListSize, args: FieldCostInput["args"]): number {
  const limits = (size.slicingArguments ?? [])
    .map((name) => args[name])
    .filter((value) => value != null)
    .map((value) =>
      checked(Array.isArray(value) ? value.length : value, "List size"),
    );
  if (!limits.length && size.assumedSize !== undefined) {
    return checked(size.assumedSize, "List size");
  }
  if (
    size.slicingArguments?.length &&
    size.requireOneSlicingArgument !== false &&
    limits.length !== 1
  ) {
    invalid("Provide exactly one list slicing argument.");
  }
  return limits.length ? Math.max(...limits) : 1;
}

/**
 * @param field List field whose elements have already been materialized.
 * @param count Requested or actual length of this list.
 * @returns The explicitly declared object cost across all items.
 */
function listElementCost(field: GraphQLField, count: number): number {
  const element = getNamedType(field.type);
  if (!isObjectType(element)) {
    return 0;
  }
  return count * checked(element.extensions.cost ?? 0);
}

/**
 * @param field Field owning the list or materialized page.
 * @param size Validated sizing declaration.
 * @returns Lists whose items are billed once on this invocation.
 */
function pricedLists(field: GraphQLField, size: ListSize) {
  const type = getNullableType(field.type);
  if (isListType(type)) {
    return [field];
  }
  if (isObjectType(type) && size.sizedFields) {
    const fields = type.getFields();
    return size.sizedFields.map((name) => fields[name]);
  }
  return [];
}

/**
 * @param defaultCost Fallback for unpriced leaves.
 * @returns Estimation and settlement using the same invocation and row prices.
 */
export function createFieldCostCalculator(defaultCost: number) {
  /**
   * @param input One resolver invocation.
   * @param rootMutation Whether the fixed mutation cost applies.
   * @returns Invocation cost before rows and children.
   */
  function getOwnCost(input: Invocation, rootMutation: boolean): number {
    const { field, args } = input;
    if (field === TypeNameMetaFieldDef) {
      return 0;
    }
    const configured = field.extensions.cost as Cost | undefined;
    const fallback = rootMutation
      ? 0
      : isCompositeType(getNamedType(field.type))
        ? 1
        : defaultCost;
    const own =
      typeof configured === "function"
        ? configured(args)
        : (configured ?? fallback);
    return (rootMutation ? 10 : 0) + checked(own);
  }

  /**
   * @param input One merged selection, including its child estimate.
   * @param rootMutation Whether the fixed mutation cost applies.
   * @returns Reservation for the selected subtree.
   */
  function estimateFieldCost(
    input: FieldCostInput,
    rootMutation: boolean,
  ): number {
    const { field, args, parent } = input;
    let total = getOwnCost(input, rootMutation);
    let children = input.childCost;
    const size = field.extensions.listSize as ListSize | undefined;
    if (size) {
      const count = requestedSize(size, args);
      for (const list of pricedLists(field, size)) {
        total += listElementCost(list, count);
      }
      if (isListType(getNullableType(field.type))) {
        children *= count;
      }
    } else if (parent) {
      const parentSize = parent.field.extensions.listSize as
        | ListSize
        | undefined;
      if (parentSize?.sizedFields?.includes(field.name)) {
        children *= requestedSize(parentSize, parent.args);
      }
    }
    return checked(total + children);
  }

  /**
   * @param input One completed resolver. Its children settle separately.
   * @param rootMutation Whether the fixed mutation cost applies.
   * @returns Measured cost, or undefined when measuring would consume a result.
   */
  function measureFieldCost(
    input: CompletedField,
    rootMutation: boolean,
  ): number | undefined {
    const { field, result } = input;
    let total = getOwnCost(input, rootMutation);
    const size = field.extensions.listSize as ListSize | undefined;
    if (size && result != null) {
      for (const list of pricedLists(field, size)) {
        const key =
          (list.extensions.nestBootPropertyName as string | undefined) ??
          list.name;
        const rows =
          list === field ? result : (result as Record<string, unknown>)[key];
        if (rows === null) {
          continue;
        }
        if (!Array.isArray(rows)) {
          return undefined;
        }
        total += listElementCost(list, rows.length);
      }
    }
    return checked(total);
  }

  return { estimateFieldCost, measureFieldCost };
}
