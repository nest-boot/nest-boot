import { mutationSuite } from "../../stryker.config.mjs";

export default mutationSuite(
  [
    "src/connection-query-builder.ts",
    "src/utils/get-sortable-fields.util.ts",
    "src/utils/filter-cost.util.ts",
    "src/utils/format-timezone-offset.util.ts",
    "src/utils/date-condition.util.ts",
    "src/utils/day-start.util.ts",
    "src/utils/is-postgres-date-in-range.util.ts",
    "src/utils/normalize-date-field.util.ts",
    "src/utils/normalize-date-filter.util.ts",
    "src/utils/relative-date.util.ts",
    "src/utils/parse-connection-query.util.ts",
    "src/utils/combine.util.ts",
    "src/utils/create-order.util.ts",
    "src/utils/decode-cursor.util.ts",
    "src/utils/encode-cursor.util.ts",
  ],
  [
    "src/connection-query-builder*.spec.ts",
    "src/connection.builder.spec.ts",
    "src/utils/decode-cursor.util.spec.ts",
    "src/utils/normalize-date-filter.util.spec.ts",
    "src/utils/normalize-date-field.util.spec.ts",
    "src/utils/relative-date.util.spec.ts",
    "src/utils/parse-connection-query.util.spec.ts",
  ],
);
