import { SKILL_LIMITS } from '@mastra/core/skills';
import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

@InputType({
  description:
    'The slug, metadata, instructions, and visibility scope for creating a new AI assistant skill.',
})
export class CreateAgentSkillInput {
  @Field(() => String, {
    description:
      'Kebab-case identifier slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique within its personal or workspace-shared scope.',
  })
  @ZodField((z) =>
    z
      .string()
      .max(SKILL_LIMITS.MAX_NAME_LENGTH)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  )
  name!: string;

  @Field(() => String, {
    description:
      'Human-readable display title of the skill, trimmed and between 1 and 240 characters.',
  })
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => String, {
    description:
      'Concise summary describing what the skill does and when the AI assistant should use it.',
  })
  @ZodField((z) =>
    z.string().trim().min(1).max(SKILL_LIMITS.MAX_DESCRIPTION_LENGTH),
  )
  description!: string;

  @Field(() => String, {
    description:
      'Non-empty Markdown instructions for the AI assistant, up to 20,000 characters.',
  })
  @ZodField((z) =>
    z
      .string()
      .min(1)
      .max(20_000)
      .refine((instructions) => instructions.trim().length > 0),
  )
  instructions!: string;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Whether to share the skill across the entire workspace (`true`, requires workspace update permission) instead of keeping it personal to the current member (`false`, default).',
  })
  @ZodField((z) => z.boolean())
  shared = false;
}
