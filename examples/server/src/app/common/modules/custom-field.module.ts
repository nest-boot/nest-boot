import { CustomFieldModule } from '@nest-boot/custom-field';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { prepareCustomFieldUpdate } from '../utils/prepare-custom-field-update.util.js';

export const CustomFieldDynamicModule = CustomFieldModule.register({
  issue: { entity: Issue, beforeUpdate: prepareCustomFieldUpdate },
  project: { entity: Project, beforeUpdate: prepareCustomFieldUpdate },
});
