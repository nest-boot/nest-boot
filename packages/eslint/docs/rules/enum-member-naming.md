# nest-boot/enum-member-naming

📝 Require UPPER_SNAKE_CASE enum members with identical string values.

<!-- end auto-generated rule header -->

Use an explicit string literal equal to each TypeScript enum member name. Names start with an uppercase ASCII letter and contain uppercase letters, digits and single underscores between segments. This keeps values consistent across GraphQL, validation and persistence.

Map external protocol tokens or numeric indices at the boundary. Check stored rows, constraints, defaults and queued payloads before changing values. The rule does not automatically rewrite public contracts.

## Examples

### Incorrect

```ts
enum State {
  inProgress = "inProgress",
  READY = "ready",
  DONE,
}
```

### Correct

```ts
enum State {
  IN_PROGRESS = "IN_PROGRESS",
  READY = "READY",
  DONE = "DONE",
}
```
