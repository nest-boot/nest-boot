import { Field, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { ProjectStatusType } from '../enums/project-status-type.enum.js';
import { ProjectStatusFieldsInput } from './project-status-fields.input.js';

@InputType({
  description:
    'The name, color, and immutable category for creating a new project status in the workspace (up to 50 statuses per workspace).',
})
export class CreateProjectStatusInput extends ProjectStatusFieldsInput {
  @Field(() => ProjectStatusType, {
    description:
      'The lifecycle category for the new project status. Cannot be changed after creation.',
  })
  @ZodField((z) => z.enum(ProjectStatusType))
  type!: ProjectStatusType;
}
