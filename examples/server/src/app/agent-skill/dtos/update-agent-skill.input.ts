import { Field, InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodField, ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CreateAgentSkillInput } from './create-agent-skill.input.js';

@InputType()
export class UpdateAgentSkillInput extends ZodPartialType(
  ZodOmitType(CreateAgentSkillInput, ['shared'] as const, OmitType),
  PartialType,
) {
  @Field(() => Boolean, { nullable: true })
  @ZodField((z) => z.boolean().optional())
  shared?: boolean;
}
