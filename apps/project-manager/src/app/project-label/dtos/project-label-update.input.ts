import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { ProjectLabelCreateInput } from './project-label-create.input.js';

@InputType({
  description:
    'The changes to apply to an existing workspace project label. Omit a field to keep its current value; pass null on `description` to clear it.',
})
export class ProjectLabelUpdateInput extends ZodPartialType(
  ProjectLabelCreateInput,
  PartialType,
) {}
