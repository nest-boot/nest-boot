import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateLabelInput } from './create-label.input.js';

@InputType()
export class UpdateLabelInput extends ZodPartialType(
  CreateLabelInput,
  PartialType,
) {}
