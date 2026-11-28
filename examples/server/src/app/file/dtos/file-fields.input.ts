import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';
import { GraphQLJSONObject } from 'graphql-type-json';

import { metadataSchema } from '@/app/common/schemas/metadata.schema.js';

import { filenameSchema } from '../schemas/filename.schema.js';

@InputType()
export class FileFieldsInput {
  @Field(() => String, { nullable: true })
  @ZodField(filenameSchema.optional())
  filename?: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().trim().max(1000).nullable().optional())
  alt?: string | null;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @ZodField(metadataSchema.optional())
  metadata?: Record<string, unknown>;
}
