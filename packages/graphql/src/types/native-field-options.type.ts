import { Field as NestField, type ReturnTypeFuncValue } from "@nestjs/graphql";

// The last Nest Field overload infers its options from the return type function.
export type NativeFieldOptions<T extends ReturnTypeFuncValue> = NonNullable<
  Parameters<typeof NestField<T>>[1]
>;
