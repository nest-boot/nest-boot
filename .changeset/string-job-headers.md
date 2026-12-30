---
"@nest-boot/queue": minor
"@nest-boot/auth": minor
"@nest-boot/job-history": minor
---

Use `Record<string, string>` for job headers. Queue transports string metadata. Auth selects `auth-` headers and restores the submitter on every attempt. Job History matches the same IDs independently of locale and other metadata.

Upgrade these packages together. Drain pending jobs and history events before upgrading. Migrate stored `headers.auth` fields and rebuild the history indexes using the Project Manager migrations as a reference. Custom authorization providers must capture flat string headers and implement `select(headers)` to identify their fields.
