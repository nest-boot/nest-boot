import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({ isAbstract: true })
export class WorkflowStateFieldsInput {
  @Field(() => String, {
    description:
      'The human-readable name of the workflow state, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace.',
  })
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update.',
  })
  @ZodField((z) =>
    z
      .string()
      .regex(/^#[a-f0-9]{6}$/i)
      .optional(),
  )
  color?: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description of when to use this workflow state, up to 5,000 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;
}
