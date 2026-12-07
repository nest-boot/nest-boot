---
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/validator": minor
---

Add `ValidatorModule` (`ValidatorModule.forRoot` / `ValidatorModule.forRootAsync` with `ValidatorModuleOptions`) to `@nest-boot/validator` to register the global Zod validation pipe via `APP_PIPE`, automatically import `ValidatorModule` in `AuthModule`, `FileModule`, and `CustomFieldModule`, and internalize `ZodValidationPipe`, `ZodValidationPipeOptions`, and `ZOD_VALIDATION_PIPE_OPTIONS`.
