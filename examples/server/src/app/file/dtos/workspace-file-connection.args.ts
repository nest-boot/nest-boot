import { ArgsType, Field } from '@nest-boot/graphql';

import { FileConnectionArgs } from './file-connection.args.js';

@ArgsType()
export class WorkspaceFileConnectionArgs extends FileConnectionArgs {
  @Field(() => Boolean, { nullable: true })
  used?: boolean;
}
