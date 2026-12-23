import type { FindOptions, ObjectQuery } from "@mikro-orm/core";

import type { CONNECTION_FIND_OPTION_KEYS } from "../graphql-connection.constants.js";

/**
 * Options for generated connection pages.
 * @template Entity - The entity type being queried.
 */
export interface ConnectionFindOptions<Entity extends object> extends Pick<
  FindOptions<Entity>,
  (typeof CONNECTION_FIND_OPTION_KEYS)[number]
> {
  /** Service restrictions intersected with the client query and filters. */
  where?: ObjectQuery<Entity>;
}
