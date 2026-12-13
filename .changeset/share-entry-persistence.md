---
"@nest-boot/eslint": minor
"@nest-boot/file": patch
"@nest-boot/job-history": patch
---

Share entry persistence checks between the app and library presets. Library entry points now report direct ORM handles and concrete repository imports, including repositories re-exported by other packages. The public preset exports and existing structure rule IDs are unchanged. Move file lifecycle and job history persistence behind services.
