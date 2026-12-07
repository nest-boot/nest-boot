---
"@nest-boot/hash": minor
"@nest-boot/eslint": patch
---

Switch `@nest-boot/hash` to Node.js native `node:crypto` Argon2id with stateless HKDF-SHA256 pepper derivation and remove `@nest-boot/database-hash`:

- `@nest-boot/hash`: replace `@node-rs/argon2` with Node.js 24 built-in `node:crypto` `argon2` and `timingSafeEqual` (zero external native binary dependencies), derive 32-byte Argon2 peppers statelessly on demand via `hkdfSync` under the `"hash"` / `"hash:<context>"` `info` domain (`HashOptions`) for shared `APP_SECRET` domain separation, make `HashService` a pure `@Injectable()` service backed by `@nest-boot/config` `ConfigModule` / `ConfigService` (removing static singleton state, `create()`, and event-loop-blocking `*Sync` methods), return `false` safely on malformed or out-of-bounds PHC strings in `verify()`, and fix `estimateEntropy()` floating-point overflow on long secrets.
- `@nest-boot/eslint`: remove obsolete `@nest-boot/database-hash` (`HashedProperty`) references from entity property rules after removing `@nest-boot/database-hash`.
