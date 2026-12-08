import { mixinCustomFieldsInput } from '@nest-boot/custom-field';
import { Field, ID, InputType, Int } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType()
export class CreateIssueInput extends mixinCustomFieldsInput() {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().max(100_000).nullable().optional())
  description?: string | null;

  @Field(() => ID)
  @ZodField(uuidIdSchema)
  stateId!: string;

  @Field(() => ID, { nullable: true })
  @ZodField(uuidIdSchema.nullable().optional())
  projectId?: string | null;

  @Field(() => ID, { nullable: true })
  @ZodField(uuidIdSchema.nullable().optional())
  parentId?: string | null;

  @Field(() => ID, { nullable: true })
  @ZodField(uuidIdSchema.nullable().optional())
  assigneeId?: string | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Instant when the issue is due.',
  })
  @ZodField((z) => z.date().nullish())
  dueAt?: Date | null;

  @Field(() => Int)
  @ZodField((z) => z.number().int().min(0).max(4))
  priority!: number;

  @Field(() => Int, {
    nullable: true,
    description: 'Estimated effort in positive integer points (1 to 100).',
  })
  @ZodField((z) => z.number().int().min(1).max(100).nullish())
  estimate?: number | null;
}
