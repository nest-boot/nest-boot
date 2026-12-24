# @nest-boot/redis

`RedisModule` provides the shared ioredis client and imports
`HealthCheckModule` to register a `redis` health indicator into `HealthCheckRegistry` by default (`healthCheck: true`):

```ts
import { RedisModule } from "@nest-boot/redis";
import { Module } from "@nestjs/common";

@Module({ imports: [RedisModule.forRoot()] })
export class AppModule {}
```

The check uses the existing client, requires it to be ready, and expects `PING`
to return `PONG` within 1000 ms. Connection errors, unexpected replies, and timeouts
report `down`; the next health request checks again and can report recovery.
Reconnecting or lazily disconnected clients report `down` without queueing more
commands. Timeout does not close or reconfigure the application's connection.
If a timed-out PING is still pending, later probes share that command until it
settles, so repeated health requests cannot accumulate PING commands.

Import `HealthCheckModule.forRoot()` in `AppModule` to expose the `/health`
endpoint (omitting `HealthCheckModule.forRoot()` leaves `/health` unmounted).
Pass `{ healthCheck: false }` to `RedisModule.forRoot` / `forRootAsync` to skip
registering the Redis health indicator.

## In-memory socketless testing (`memory://`)

Install the optional `js-redis-server` peer dependency (`pnpm add -D js-redis-server`) to use `REDIS_URL=memory://` (or `RedisModule.forRoot({ url: "memory://" })`, `resolveRedisUrl("memory://")`, and `createMemoryRedisConnection()`). Unnamed `memory://` URLs are shared across modules within the same NestJS container and isolated across containers; `memory://<name>` shares an instance by name within the current Node.js process.
