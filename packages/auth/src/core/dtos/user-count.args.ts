import { ArgsType } from "@nest-boot/graphql";

import { userConnectionDefinition } from "../connections/user.connection-definition.js";

/** User count filters. */
@ArgsType()
export class UserCountArgs extends userConnectionDefinition.CountArgs {}
