import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { CreateProjectInput } from './create-project.input.js';

@InputType({
  description:
    'The changes to apply to an active project. Omit a field to keep its current value; pass null on `description`, `startDate`, `targetDate`, or `priority` to clear it.',
})
export class UpdateProjectInput extends ZodPartialType(
  CreateProjectInput,
  PartialType,
) {}
