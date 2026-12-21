import { createDynamicEnumType, GraphQLModule } from "../index.js";

it("separates dynamic type declarations from feature contributions", () => {
  const options = { name: "Owner", description: "Record owners." };
  const type = createDynamicEnumType(options);
  const values = { ISSUE: { value: "Issue" } };
  GraphQLModule.forFeature({ enums: [{ type, values }] });

  const copy = { ...type };
  // @ts-expect-error Spreading a reference loses its Reflect metadata.
  GraphQLModule.forFeature({ enums: [{ type: copy, values }] });
  // @ts-expect-error A dynamic enum must have a description.
  createDynamicEnumType({ name: "Owner" });
  // @ts-expect-error Members belong to features.
  createDynamicEnumType({ ...options, values });
  // @ts-expect-error Each contribution requires values.
  GraphQLModule.forFeature({ enums: [{ type }] });
  const legacy = { type, ...options, values };
  // @ts-expect-error Type metadata cannot be overridden in a contribution.
  GraphQLModule.forFeature({ enums: [legacy] });
});
