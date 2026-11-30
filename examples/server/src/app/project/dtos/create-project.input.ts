import { mixinCustomFieldsInput } from '@nest-boot/custom-field';
import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType()
export class CreateProjectInput extends mixinCustomFieldsInput() {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;
}
