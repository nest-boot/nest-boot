import { CommandFactory } from '@nest-boot/command';
import { DatabaseModule } from '@nest-boot/database';
import { ReplModule } from '@nest-boot/repl';

import { AppModule } from './app/app.module.js';
import { migrations } from './database/migrations/index.js';

await CommandFactory.run([
  AppModule,
  DatabaseModule.forFeature({ migrations }),
  ReplModule,
]);
