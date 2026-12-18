import type { GraphQLEnumOptions } from "@nest-boot/graphql";

/** Identity represented by a workspace member. */
export enum WorkspaceMemberType {
  /** A membership linked to a login user. */
  USER = "USER",
  /** A workspace identity used by automation, without a login user. */
  SERVICE_ACCOUNT = "SERVICE_ACCOUNT",
}

/** GraphQL documentation for WorkspaceMemberType. */
export const workspaceMemberTypeEnum = {
  type: WorkspaceMemberType,
  name: "WorkspaceMemberType",
  description: "Kind of principal represented by a workspace member record.",
  valuesMap: {
    USER: {
      description:
        "Interactive human membership linked to a platform `User` account.",
    },
    SERVICE_ACCOUNT: {
      description:
        "Non-interactive workspace automation identity authenticated via workspace API keys.",
    },
  },
} satisfies GraphQLEnumOptions;
