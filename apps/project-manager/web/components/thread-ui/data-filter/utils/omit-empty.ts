import { omitBy } from "lodash-es";

import { isEmpty } from "./is-empty.js";

export const omitEmpty = (
  obj: Record<string, unknown>,
): Record<string, unknown> => omitBy(obj, isEmpty);
