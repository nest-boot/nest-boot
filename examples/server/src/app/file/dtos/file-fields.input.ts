import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { filenameSchema } from '../schemas/filename.schema.js';

@InputType()
export class FileFieldsInput {
  @Field(() => String, { nullable: true })
  @ZodField(filenameSchema.optional())
  filename?: string;

  @Field(() => String, { nullable: true })
  @ZodField((z) => z.string().trim().max(1000).nullable().optional())
  alt?: string | null;
}
