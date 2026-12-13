# nest-boot/queue-processor-name

📝 Require a processor class name to match its declared job class.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Requires queue consumer classes decorated with `@Processor(SomeJob)` to be named `<Name>Processor` (stripping any trailing `Job` suffix from the job class name before appending `Processor`).

## Examples

### Incorrect

```ts
import { Processor } from "@nest-boot/queue";

class EmailJob {}

@Processor(EmailJob)
export class SmsProcessor {}
```

### Correct

```ts
import { Processor } from "@nest-boot/queue";

class EmailJob {}

@Processor(EmailJob)
export class EmailProcessor {}
```
