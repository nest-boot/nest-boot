import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';
import { GraphQLJSONObject } from 'graphql-type-json';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import { metadataSchema } from '@/app/common/schemas/metadata.schema.js';

@InputType()
export class CreateCommentInput {
  @Field(() => ID)
  @ZodField(bigintIdSchema)
  issueId!: string;

  @Field(() => String)
  @ZodField((z) =>
    z
      .string()
      .max(100_000)
      .refine((body) => body.trim().length > 0),
  )
  body!: string;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @ZodField(metadataSchema.optional())
  metadata?: Record<string, unknown>;
}
