import { SKILL_LIMITS } from '@mastra/core/skills';
import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';
import { GraphQLJSONObject } from 'graphql-type-json';

import { metadataSchema } from '@/app/common/schemas/metadata.schema.js';

@InputType()
export class CreateAgentSkillInput {
  @Field(() => String)
  @ZodField((z) =>
    z
      .string()
      .max(SKILL_LIMITS.MAX_NAME_LENGTH)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  )
  name!: string;

  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => String)
  @ZodField((z) =>
    z.string().trim().min(1).max(SKILL_LIMITS.MAX_DESCRIPTION_LENGTH),
  )
  description!: string;

  @Field(() => String)
  @ZodField((z) =>
    z
      .string()
      .min(1)
      .max(20_000)
      .refine((instructions) => instructions.trim().length > 0),
  )
  instructions!: string;

  @Field(() => Boolean, { defaultValue: false })
  @ZodField((z) => z.boolean())
  shared = false;

  @Field(() => GraphQLJSONObject, { nullable: true })
  @ZodField(metadataSchema.optional())
  metadata?: Record<string, unknown>;
}
