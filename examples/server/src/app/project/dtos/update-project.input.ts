import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateProjectInput } from './create-project.input.js';

@InputType()
export class UpdateProjectInput extends ZodPartialType(
  CreateProjectInput,
  PartialType,
) {}
