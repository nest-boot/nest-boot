import {
  type Cost,
  Field,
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
