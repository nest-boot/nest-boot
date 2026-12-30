---
"@nest-boot/queue": minor
"@nest-boot/auth": minor
"@nest-boot/job-history": minor
---

Use `Record<string, string>` for job headers. Queue transports string metadata and reserves the `auth-` prefix for authorization providers. Auth captures and restores submitter IDs. Job History matches the same IDs independently of locale and other metadata.

Upgrade these packages together. Drain pending jobs and history events before upgrading. Migrate stored `headers.auth` fields and rebuild the history indexes using the Project Manager migrations as a reference. Custom authorization providers must return flat `auth-` headers.
