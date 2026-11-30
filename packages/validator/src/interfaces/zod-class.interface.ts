import type { Type } from "@nestjs/common";

/** A class-like value whose instance shape is used as schema output. */
export interface ZodClass<T extends object = object> extends Type<T> {
  /** Runtime class name used in declaration errors. */
  readonly name: string;
  /** The class prototype. */
  readonly prototype: T;
}
