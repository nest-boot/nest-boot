import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';
import { GraphQLJSONObject } from 'graphql-type-json';

import { metadataSchema } from '@/app/common/schemas/metadata.schema.js';

@InputType()
export class CreateProjectInput {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(120))
  name!: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().trim().max(5000).nullable().optional())
  description?: string | null;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @ZodField(metadataSchema.optional())
  metadata?: Record<string, unknown>;
}
