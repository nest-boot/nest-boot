import { Type } from "@mikro-orm/core";
import { Property } from "@mikro-orm/decorators/legacy";
import { expectTypeOf, test } from "vitest";

import { VectorType } from "../index.js";

class Document {
  @Property({ type: new VectorType(1536), nullable: true })
  embedding?: number[];

  @Property({ type: VectorType })
  vector!: number[];
}

test("exposes VectorType as a MikroORM mapped Type for property decorators and Type.getType", () => {
  const type = new VectorType(3);
  const cached = Type.getType(VectorType);

  expectTypeOf(type).toExtend<
    Type<number[] | null | undefined, string | null | undefined>
  >();
  expectTypeOf(cached).toEqualTypeOf<VectorType>();
  expectTypeOf<Document["embedding"]>().toEqualTypeOf<number[] | undefined>();
  expectTypeOf<Document["vector"]>().toEqualTypeOf<number[]>();
});
