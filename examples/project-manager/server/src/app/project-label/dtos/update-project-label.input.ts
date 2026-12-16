import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateProjectLabelInput } from './create-project-label.input.js';

@InputType({
  description:
    'The changes to apply to an existing workspace project label. Omit a field to keep its current value; pass null on `description` to clear it.',
})
export class UpdateProjectLabelInput extends ZodPartialType(
  CreateProjectLabelInput,
  PartialType,
) {}
