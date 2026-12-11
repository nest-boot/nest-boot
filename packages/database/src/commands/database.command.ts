// eslint-disable-next-line no-restricted-imports -- Database administration commands operate on the configured schema, migrator and seeder.
import { MikroORM } from "@mikro-orm/core";
import { BaseCommand } from "@nest-boot/command";
import { Inject } from "@nestjs/common";

/** Base class for commands using the application's initialized ORM. */
export abstract class DatabaseCommand extends BaseCommand {
  constructor(@Inject(MikroORM) protected readonly orm: MikroORM) {
    super();
  }
}
