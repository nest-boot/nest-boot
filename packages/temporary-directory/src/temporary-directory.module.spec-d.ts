import { TemporaryDirectoryModule } from "./temporary-directory.module.js";

it("rejects path syntax in prefix literals and accepts configuration strings", () => {
  TemporaryDirectoryModule.forRoot();
  TemporaryDirectoryModule.forRoot({ prefix: "nest-boot-" });
  TemporaryDirectoryModule.forRoot({ prefix: process.env.TMP_PREFIX });
  // @ts-expect-error Relative paths cannot be used as filename prefixes.
  TemporaryDirectoryModule.forRoot({ prefix: "../outside" });
  // @ts-expect-error A Windows path separator is invalid on every platform.
  TemporaryDirectoryModule.forRoot({ prefix: "outside\\dir" });
  TemporaryDirectoryModule.forRootAsync({
    useFactory: () => ({ prefix: "report-" }),
  });
  TemporaryDirectoryModule.forRootAsync({
    // @ts-expect-error An async registration also validates literal prefixes.
    useFactory: () => ({ prefix: "/outside" }),
  });
});
