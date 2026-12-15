import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateLabelInput } from './create-label.input.js';

@InputType({
  description:
    'The changes to apply to an existing workspace issue label. Omit a field to keep its current value; pass null on `description` to clear it.',
})
export class UpdateLabelInput extends ZodPartialType(
  CreateLabelInput,
  PartialType,
) {}
