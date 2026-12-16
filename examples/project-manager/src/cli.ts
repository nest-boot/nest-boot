import { CommandFactory } from '@nest-boot/command';
import { DatabaseModule } from '@nest-boot/database';

import { AppModule } from './app/app.module.js';
import { migrations } from './database/migrations/index.js';

await CommandFactory.run([
  AppModule,
  DatabaseModule.forFeature({ migrations }),
]);
