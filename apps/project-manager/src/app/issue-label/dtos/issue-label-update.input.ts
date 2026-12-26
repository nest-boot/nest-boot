import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { IssueLabelCreateInput } from './issue-label-create.input.js';

@InputType({
  description:
    'The changes to apply to an existing workspace issue label. Omit a field to keep its current value; pass null on `description` to clear it.',
})
export class IssueLabelUpdateInput extends ZodPartialType(
  IssueLabelCreateInput,
  PartialType,
) {}
