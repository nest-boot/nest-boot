import { Field, InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodField, ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CreateAgentSkillInput } from './create-agent-skill.input.js';

@InputType({
  description:
    'The changes to apply to an existing AI assistant skill. Omitted fields keep their current values.',
})
export class UpdateAgentSkillInput extends ZodPartialType(
  ZodOmitType(CreateAgentSkillInput, ['shared'] as const, OmitType),
  PartialType,
) {
  @Field(() => Boolean, {
    nullable: true,
    description:
      'Updated visibility scope: `true` converts the skill to workspace-shared (requires workspace update permission), `false` converts it to a personal skill owned by the current member, and omitting it keeps the current scope.',
  })
  @ZodField((z) => z.boolean().optional())
  shared?: boolean;
}
