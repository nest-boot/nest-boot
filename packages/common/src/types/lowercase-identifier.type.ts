type LowercaseLetter =
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "h"
  | "i"
  | "j"
  | "k"
  | "l"
  | "m"
  | "n"
  | "o"
  | "p"
  | "q"
  | "r"
  | "s"
  | "t"
  | "u"
  | "v"
  | "w"
  | "x"
  | "y"
  | "z";

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

type IdentifierSegmentChar = LowercaseLetter | Digit;

type ValidTail<
  Value extends string,
  Separator extends string,
> = Value extends ""
  ? true
  : Value extends `${Separator}${infer AfterSeparator}`
    ? AfterSeparator extends `${IdentifierSegmentChar}${infer Rest}`
      ? ValidTail<Rest, Separator>
      : false
    : Value extends `${IdentifierSegmentChar}${infer Rest}`
      ? ValidTail<Rest, Separator>
      : false;

/**
 * Validates a lowercase ASCII identifier literal separated by single `Separator` characters.
 *
 * Identifiers must start with a lowercase ASCII letter, contain only lowercase ASCII letters,
 * digits, and single `Separator` characters, and must not end with `Separator`.
 * Invalid literals and non-literal string types evaluate to `never`.
 * @template Value - String literal or union of string literals to validate.
 * @template Separator - Allowed single-character segment separator, if any.
 */
export type LowercaseIdentifier<
  Value extends string,
  Separator extends string = never,
> = Value extends `${LowercaseLetter}${infer Rest}`
  ? ValidTail<Rest, Separator> extends true
    ? Value
    : never
  : never;
