import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({ isAbstract: true })
export class WorkflowStateFieldsInput {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) =>
    z
      .string()
      .regex(/^#[a-f0-9]{6}$/i)
      .optional(),
  )
  color?: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;
}
