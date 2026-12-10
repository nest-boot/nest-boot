# @nest-boot/temporary-directory

Request-context-scoped temporary directories for NestJS applications. The first valid
`create()` call in a request allocates its isolated root under the operating
system's temporary directory. Concurrent calls share this root, which is
removed automatically when the request context finishes.

## Requirements

- Node.js `>=24.21.0`
- NestJS 12
- `@nest-boot/request-context` 8

## Installation

```bash
pnpm add @nest-boot/temporary-directory @nest-boot/request-context
```

## Module Registration

Import `TemporaryDirectoryModule` directly in each module whose providers inject `TemporaryDirectoryService`. To customize the shared parent, register `TemporaryDirectoryModule.forRoot({ baseDir: "my-app" })` in the root module. The default `baseDir` is `"nest-boot"`. Use a single directory name under the system temporary directory. On POSIX systems, an existing parent must belong to the application user and only its owner may have write permission.

```typescript
import { TemporaryDirectoryModule } from "@nest-boot/temporary-directory";
import { Module } from "@nestjs/common";

@Module({
  imports: [TemporaryDirectoryModule],
  providers: [ImageService],
})
export class ImageModule {}
```

## Usage

Inject `TemporaryDirectoryService` and call `create()` from work running inside
an active request context:

```typescript
import { TemporaryDirectoryService } from "@nest-boot/temporary-directory";
import { Injectable } from "@nestjs/common";

@Injectable()
export class ImageService {
  constructor(
    private readonly temporaryDirectoryService: TemporaryDirectoryService,
  ) {}

  async process(): Promise<void> {
    const workDirectory = await this.temporaryDirectoryService.create();
    const imageDirectory = await this.temporaryDirectoryService.create("image");

    // Await all work that uses these paths before the request finishes.
  }
}
```

Node.js appends six random characters to each created directory:

```text
<system temp>/nest-boot/XXXXXX/XXXXXX
<system temp>/nest-boot/XXXXXX/image/XXXXXX
```

The optional namespace must match `/^[A-Za-z0-9_-]+$/` and contain at most 64
characters. Empty strings, path separators, dots, whitespace, and Unicode
characters are rejected with a `TypeError`.

The request root, all namespace directories, and their contents are removed
after the request context resolves or rejects. Cleanup starts when the context
finishes, so do not start detached work that continues using a returned path.
Uncatchable termination such as `SIGKILL`, a runtime crash, or power loss can
prevent immediate disposal; keeping roots under the system temporary directory
allows the operating system to apply its normal eventual-cleanup policy.

## Documentation

- [English guide](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/temporary-directory.mdx)
- [简体中文指南](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/temporary-directory.zh-Hans.mdx)

## License

[MIT](https://github.com/nest-boot/nest-boot/blob/main/LICENSE)
