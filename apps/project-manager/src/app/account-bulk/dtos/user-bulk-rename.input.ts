import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({ description: 'A platform user and their new display name.' })
export class UserBulkRenameInput {
  @Field(() => ID, { description: 'Platform user ID.' })
  @ZodField((z) => z.uuid())
  id!: string;

  @Field(() => String, { description: 'New display name.' })
  @ZodField((z) => z.string().trim().min(1).max(255))
  name!: string;
}
