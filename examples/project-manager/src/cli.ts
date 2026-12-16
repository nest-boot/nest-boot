/// <reference types="vite/client" />

import { basename } from 'node:path';

import type { Constructor } from '@mikro-orm/core';
import type { Migration } from '@mikro-orm/migrations';
import { CommandFactory } from '@nest-boot/command';
import { DatabaseModule } from '@nest-boot/database';

import { AppModule } from '@/app/app.module.js';

const migrations = import.meta.glob<Record<string, Constructor<Migration>>>(
  ['./database/migrations/Migration*.ts', '!./database/migrations/*.d.ts'],
  { eager: true },
);

// Keep migration names and execution order stable after bundling.
const migrationsList = Object.keys(migrations)
  .sort()
  .map((path) => {
    const name = basename(path, '.ts');
    const migration = migrations[path][name];
    if (!migration) {
      throw new Error(`Expected ${path} to export ${name}`);
    }
    return { name, class: migration };
  });

await CommandFactory.run({
  module: class CliModule {},
  imports: [AppModule, DatabaseModule.forFeature({ migrationsList })],
});
