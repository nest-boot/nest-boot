import { Field, InterfaceType } from "@nest-boot/graphql";

import { UserFileConnection } from "../dtos/user-file.connection.js";

@InterfaceType({
  description: "A resource with references to managed user files.",
})
export abstract class HasUserFileReferences {
  @Field(() => UserFileConnection, {
    description: "Managed user files actively referenced by this resource.",
  })
  declare files: UserFileConnection;
}
