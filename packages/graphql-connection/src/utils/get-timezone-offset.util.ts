import { REQUEST, RequestContext } from "@nest-boot/request-context";
import { GraphQLError } from "graphql";

/**
 * Returns client timezone offset from request headers, or the default offset.
 * @returns Client timezone offset from request headers, or the default offset.
 */
export function getTimezoneOffset(): number {
  const request = RequestContext.isActive()
    ? RequestContext.get<{
        headers?: Record<string, string | string[] | undefined>;
      }>(REQUEST)
    : undefined;
  const header = request?.headers?.["x-timezone-offset"];
  if (header === undefined) {
    return 0;
  }
  if (typeof header === "string" && /^-?\d{1,3}$/.test(header)) {
    const offset = Number(header);
    if (Math.abs(offset) <= 14 * 60) {
      return offset;
    }
  }
  throw new GraphQLError(
    "Invalid X-Timezone-Offset header: expected integer minutes between -840 and 840",
    {
      extensions: { code: "BAD_USER_INPUT" },
    },
  );
}
