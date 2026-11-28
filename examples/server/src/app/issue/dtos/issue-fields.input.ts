import { Field, ID, InputType, Int } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';
import { GraphQLJSONObject } from 'graphql-type-json';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { metadataSchema } from '@/app/common/schemas/metadata.schema.js';

@InputType({ isAbstract: true })
export class IssueFieldsInput {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().max(100_000).nullable().optional())
  description?: string | null;

  @Field(() => ID)
  @ZodField(bigintIdSchema)
  stateId!: string;

  @Field(() => ID, { nullable: true })
  @ZodField(bigintIdSchema.nullable().optional())
  projectId?: string | null;

  @Field(() => ID, { nullable: true })
  @ZodField(bigintIdSchema.nullable().optional())
  assigneeId?: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'Calendar date in YYYY-MM-DD format.',
  })
  @ZodField((z) => z.iso.date().nullable().optional())
  dueDate?: string | null;

  @Field(() => Int)
  @ZodField((z) => z.number().int().min(0).max(4))
  priority!: number;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @ZodField(metadataSchema.optional())
  metadata?: Record<string, unknown>;
}
