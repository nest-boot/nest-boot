---
"@nest-boot/graphql": patch
---

Skip argument preparation when the client has disconnected. If a transform fails, wait for the other transforms in its batch to finish before reporting the error or pulling the next subscription event.
