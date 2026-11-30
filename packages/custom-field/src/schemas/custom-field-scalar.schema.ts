import { z } from "zod";

export const scalarSchemas = {
  text: z.string().max(4096),
  textarea: z.string().max(65536),
  integer: z.int(),
  decimal: z.number(),
  boolean: z.boolean(),
  date: z.iso.date(),
  datetime: z.iso.datetime({ offset: true }),
  url: z.httpUrl(),
  entity_reference: z.uuid(),
  money: z.strictObject({
    amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }),
  json: z.json(),
};
