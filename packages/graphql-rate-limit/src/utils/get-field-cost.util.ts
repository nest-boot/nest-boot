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

type CompletedField = Pick<FieldCostInput, "field" | "args"> & {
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
 * @returns Validated points before another term can offset them.
 */
function checked(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    invalid("Field cost must be a finite non-negative number.");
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
    .map((value) => (Array.isArray(value) ? value.length : Number(value)));
  if (!limits.length && size.assumedSize !== undefined) {
    return checked(size.assumedSize);
  }
  if (
    size.slicingArguments?.length &&
    size.requireOneSlicingArgument !== false &&
    limits.length !== 1
  ) {
    invalid("Provide exactly one list slicing argument.");
  }
  return limits.length ? checked(Math.max(0, ...limits)) : 1;
}

/**
 * @param field List field whose elements have already been materialized.
 * @param count Requested or actual length of this list.
 * @returns The explicitly declared object cost across all items.
 */
function listElementCost(field: GraphQLField, count: number): number {
  const weight = getNamedType(field.type).extensions.cost as number | undefined;
  return count * checked(weight ?? 0);
}

/**
 * @param input One merged selection during estimation or one completed resolver.
 * @param rootMutation Whether the fixed mutation cost applies.
 * @param defaultCost Fallback for unpriced leaves.
 * @returns Estimated subtree cost or the completed field's own contribution.
 */
export function getFieldCost(
  input: FieldCostInput | CompletedField,
  rootMutation: boolean,
  defaultCost: number,
): number {
  const { field, args } = input;
  if (field === TypeNameMetaFieldDef) {
    return 0;
  }
  const type = getNullableType(field.type);
  const configured = field.extensions.cost as Cost | undefined;
  const fallback = rootMutation
    ? 0
    : isCompositeType(getNamedType(type))
      ? 1
      : defaultCost;
  const own =
    typeof configured === "function"
      ? configured(args)
      : (configured ?? fallback);
  let total = (rootMutation ? 10 : 0) + checked(own);
  const size = field.extensions.listSize as ListSize | undefined;
  const estimate = "childCost" in input;
  let children = estimate ? input.childCost : 0;
  if (size) {
    const count = estimate ? requestedSize(size, args) : 0;
    const length = (rows: unknown) =>
      estimate ? count : Array.isArray(rows) ? rows.length : 0;
    const result = estimate ? undefined : input.result;
    if (isListType(type)) {
      total += listElementCost(field, length(result));
      children *= count;
    } else if (isObjectType(type)) {
      // Price each materialized list once on the parent, even when omitted or aliased.
      for (const name of new Set(size.sizedFields)) {
        const list = type.getFields()[name];
        if (!list || !isListType(getNullableType(list.type))) {
          invalid(`Expected a list field at ${type.name}.${name}.`);
        }
        const rows = (result as Record<string, unknown> | null)?.[name];
        total += listElementCost(list, length(rows));
      }
    }
  } else if (estimate && input.parent) {
    const parentSize = input.parent.field.extensions.listSize as
      | ListSize
      | undefined;
    if (parentSize?.sizedFields?.includes(field.name)) {
      children *= requestedSize(parentSize, input.parent.args);
    }
  }
  return checked(total + children);
}
