import { InputType, PartialType } from '@nest-boot/graphql';
import { ZodPartialType } from '@nest-boot/validator';

import { ProjectStatusFieldsInput } from './project-status-fields.input.js';

@InputType({
  description:
    'The changes to apply to an existing project status. Omitted fields keep their current values; the status’s `type` cannot be changed.',
})
export class UpdateProjectStatusInput extends ZodPartialType(
  ProjectStatusFieldsInput,
  PartialType,
) {}
