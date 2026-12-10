---
"@nest-boot/custom-field": major
---

Register the custom field definition resolver as a native Nest provider when a domain registers owners with `CustomFieldModule.forFeature([Owner])`. The feature module also exports `CustomFieldService`, so domains can remove the additional bare import.

Register the process-wide owner enum from the active feature modules before code-first schema generation. Run one Nest application per process.
