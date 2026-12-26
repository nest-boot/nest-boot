import { Field, ObjectType } from '@nest-boot/graphql';

import { WorkspaceSettingsView } from './workspace-settings-view.object.js';

@ObjectType({ description: 'The result of updating workspace settings.' })
export class WorkspaceSettingsUpdatePayload {
  @Field(() => WorkspaceSettingsView, { description: 'The saved settings.' })
  settings!: WorkspaceSettingsView;
}
