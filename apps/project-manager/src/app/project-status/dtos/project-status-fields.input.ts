import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({ isAbstract: true })
export class ProjectStatusFieldsInput {
  @Field(() => String, {
    description:
      'The human-readable name of the project status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace.',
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
      'Optional description of when to use this project status, up to 5,000 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'Whether projects may remain in this status without a planned end. Defaults to false on creation.',
  })
  @ZodField((z) => z.boolean().optional())
  indefinite?: boolean;
}
