import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

/** Isolate the database used by file transport tests. */
@Module({
  imports: [
    DatabaseModule.forRoot({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [],
    }),
  ],
})
export class FileTestModule {}
