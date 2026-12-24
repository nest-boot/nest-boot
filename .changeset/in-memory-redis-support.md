---
"@nest-boot/redis": minor
"@nest-boot/queue": minor
---

Add socketless in-memory Redis support (`REDIS_URL=memory://`, `memory://<name>`, `url` module option, `resolveRedisUrl`, and `createMemoryRedisConnection`) powered by the optional `js-redis-server` peer dependency, sharing unnamed `memory://` instances across modules within the same NestJS container while isolating distinct containers.
