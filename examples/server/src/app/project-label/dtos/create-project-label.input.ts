import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({
  description: 'The details for creating a new workspace project label.',
})
export class CreateProjectLabelInput {
  @Field(() => String, {
    description:
      'The label name, trimmed and between 1 and 120 characters, unique within the workspace.',
  })
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, {
    description:
      'The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`.',
  })
  @ZodField((z) => z.string().regex(/^#[a-f0-9]{6}$/i))
  color!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().max(5000).nullable().optional())
  description?: string | null;
}
