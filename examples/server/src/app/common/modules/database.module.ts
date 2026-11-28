import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { DatabaseModule } from '@nest-boot/database';

import { WorkspaceStatesSubscriber } from '@/app/workflow-state/subscribers/workspace-states-subscriber.js';

import { createSessionContext } from '../utils/create-session-context.util.js';

export const DatabaseDynamicModule = DatabaseModule.forRootAsync({
  driverHint: PostgreSqlDriver,
  useFactory: () => ({
    // Feature modules register their entities through DatabaseModule.forFeature.
    entities: [],
    subscribers: [new WorkspaceStatesSubscriber()],
    session: createSessionContext,
  }),
});
