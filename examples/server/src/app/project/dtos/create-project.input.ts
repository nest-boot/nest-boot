import { mixinCustomFieldsInput } from '@nest-boot/custom-field';
import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({
  description:
    'The details for creating a new project in the current workspace.',
})
export class CreateProjectInput extends mixinCustomFieldsInput() {
  @Field(() => String, {
    description: 'The project name, trimmed and between 1 and 120 characters.',
  })
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional summary of the project, trimmed and up to 5,000 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;
}
