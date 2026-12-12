import {
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
} from "graphql/index.js";

import { FIELD_COST_RESERVATION_HANDLERS } from "../graphql.constants.js";
import { setFieldCostReservationHandler } from "./set-field-cost-reservation-handler.util.js";

it("tracks simultaneous reservations by field execution without writing to resolve info", async () => {
  const callbacks = { first: vi.fn(), second: vi.fn() };
  const schema = new GraphQLSchema({
    query: new GraphQLObjectType({
      name: "Query",
      fields: {
        entry: {
          type: GraphQLString,
          async resolve(_source, _args, _context, info) {
            const key = String(info.path.key) as keyof typeof callbacks;
            Object.freeze(info);
            expect(FIELD_COST_RESERVATION_HANDLERS.get(info)).toBeUndefined();
            setFieldCostReservationHandler(info, callbacks[key]);
            await Promise.resolve();
            await FIELD_COST_RESERVATION_HANDLERS.get(info)?.({ key });
            return key;
          },
        },
      },
    }),
  });
  expect(
    await graphql({ schema, source: "{ first: entry second: entry }" }),
  ).toEqual({ data: { first: "first", second: "second" } });
  expect(callbacks.first.mock.calls).toEqual([[{ key: "first" }]]);
  expect(callbacks.second.mock.calls).toEqual([[{ key: "second" }]]);
});
