---
"@nest-boot/database": minor
"@nest-boot/eslint": minor
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/jwt": patch
"@nest-boot/queue-api": patch
---

Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.

The app preset also reports database module re-exports from domain modules.

Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
