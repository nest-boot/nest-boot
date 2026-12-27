import { InputType } from '@nest-boot/graphql';

import { LabelFieldsInput } from '@/app/common/dtos/label-fields.input.js';

@InputType({
  description: 'The details for creating a new workspace project label.',
})
export class ProjectLabelCreateInput extends LabelFieldsInput {}
