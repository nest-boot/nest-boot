import { CommandFactory } from '@nest-boot/command';
import { repl } from '@nest-boot/repl';

import { AppModule } from '@/app/app.module.js';

// Both entry points create a Nest context. Select one before bootstrapping.
if (process.argv.length === 3 && process.argv[2] === 'repl') {
  await repl(AppModule);
} else {
  await CommandFactory.run(AppModule);
}
