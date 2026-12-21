---
"@nest-boot/file": patch
---

Batch database reads when signing download URLs for user and workspace files. Each link uses persisted metadata and checks read access without overwriting unsaved edits.
