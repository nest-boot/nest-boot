import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { DatabaseModule } from '@nest-boot/database';

import { createSessionContext } from '@/app/common/utils/create-session-context.util.js';

export const DatabaseDynamicModule = DatabaseModule.forRootAsync({
  driver: PostgreSqlDriver,
  useFactory: () => ({
    // Feature modules register their entities through DatabaseModule.forFeature.
    entities: [],
    session: createSessionContext,
  }),
});
