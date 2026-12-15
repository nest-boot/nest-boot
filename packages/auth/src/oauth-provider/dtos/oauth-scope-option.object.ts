import { Field, ObjectType } from "@nest-boot/graphql";

import { OAuthScope } from "../enums/oauth-scope.enum.js";

/** Maps a generated GraphQL enum member to its OAuth protocol value. */
@ObjectType({ description: "An OAuth scope available for workspace consent." })
export class OAuthScopeOption {
  /** Typed scope identifier for GraphQL clients. */
  @Field(() => OAuthScope, { description: "GraphQL identifier for the scope." })
  scope!: OAuthScope;

  /** Original string used in the space-delimited OAuth scope parameter. */
  @Field(() => String, {
    description: "Exact value used in the OAuth scope parameter.",
  })
  value!: string;
}
