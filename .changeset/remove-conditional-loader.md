---
"@nest-boot/common": minor
---

Remove `ConditionalModule.registerWhen`, `ConditionalModuleOptions`, and `ConditionalModuleLoader`. Choose optional module imports before bootstrap. For behavior controlled by injected configuration, configure the provider through its factory.
