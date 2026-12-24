---
"@nest-boot/file": minor
"@nest-boot/eslint": patch
---

- `@nest-boot/file`: Automatically start an isolated loopback `fauxqs` S3 server when `ConfigService.isTesting` (`NODE_ENV=testing`) is active and no S3 endpoint is configured.
- `@nest-boot/eslint`: Keep letters and digits attached within the same word when deriving expected kebab-case filenames (for example `S3` -> `s3` and `Ipv6` -> `ipv6`).
