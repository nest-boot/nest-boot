---
"@nest-boot/file": major
---

Store file reference owners as a mapped table name and a text ID. UUID, bigint and text owners can share a file without per-owner foreign key columns. A trigger checks and locks the owner on writes. Hard deletes clean up its references with an `AFTER DELETE` trigger.

Migrate existing references by dropping dependent policies and generated owner columns before casting `owner_id` to text. Install the new triggers and policies in the same migration. Standalone `createFileMapping` registrations now include the owner classes in `entities`. An update trigger rejects changes to the ID or user/workspace scope of a referenced owner and uses `WHEN` for conventional ID columns to skip ordinary updates.
