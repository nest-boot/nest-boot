import { InputType, OmitType, PartialType } from '@nest-boot/graphql';
import { ZodOmitType, ZodPartialType } from '@nest-boot/validator';

import { CreateProjectInput } from './create-project.input.js';

@InputType()
export class UpdateProjectInput extends ZodPartialType(
  ZodOmitType(CreateProjectInput, ['customFields'], OmitType),
  PartialType,
) {}
