---
"@nest-boot/database": minor
---

Add `toSearchableText(input)` to prepare text for native inserts and `$fulltext` queries. It joins the same lowercase tokens as `@SearchableProperty` and returns `null` when the input contains no words.
