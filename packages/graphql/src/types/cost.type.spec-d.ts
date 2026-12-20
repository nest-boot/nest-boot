import {
  type Cost,
  Field,
  Int,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Subscription,
} from "../index.js";

class Book {}
const cost: Cost<{ limit: number }> = ({ limit }) => limit;
const options = { cost, listSize: { slicingArguments: ["limit"] } };
Query(() => [Book], options);
Mutation(() => [Book], options);
Subscription(() => [Book], options);
ResolveField(() => [Book], options);
Field(() => [Book], { cost: 0, listSize: { assumedSize: 3 } });
// @ts-expect-error Object defaults are static.
ObjectType({ cost });
// @ts-expect-error Only resolver decorators accept argument functions.
Field(() => Book, { cost });
// @ts-expect-error Pricing receives only the arguments.
Query(() => Book, { cost: (_args: object, _result: Book) => 1 });

class Page {
  data!: Book[];
}
const status = { Active: "active" } as const;
const page = { listSize: { assumedSize: 3, sizedFields: ["items"] } } as const;
Query(() => Page);
Query(() => Page, page);
ResolveField("page", () => Page, page);
Field(() => Page, page);
Query(() => [Int], options);
// @ts-expect-error Overriding an object result's listSize requires target fields.
Query(() => Page, options);
// @ts-expect-error An empty list of target fields cannot size a page.
Mutation(() => Page, { listSize: { sizedFields: [] } });
// @ts-expect-error A direct list owns its size.
Subscription(() => [Book], page);
// @ts-expect-error Named field resolvers follow the same list rules.
ResolveField("books", () => [Book], page);
// @ts-expect-error Scalar results cannot declare a list size.
ResolveField(() => String, options);
// @ts-expect-error A GraphQL scalar is not a page.
Query(() => Int, page);
// @ts-expect-error Enum values have no list fields.
Query(() => status, page);
// @ts-expect-error Direct list fields cannot name nested targets.
Field(() => [Book], page);
// @ts-expect-error Object fields require target fields.
Field(() => Page, { listSize: { assumedSize: 2 } });
