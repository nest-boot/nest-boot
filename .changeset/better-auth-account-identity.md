---
"@nest-boot/auth": minor
---

**Breaking change in v8.** Upgrade Better Auth to `^1.7.30`. Remove `Account.issuer` from client queries, types and writes. Coordinate the server, client and database upgrades because older clients still query the field and new account writes omit the required column on the old schema.

Before dropping `issuer`, check existing accounts for duplicates under the new key.

```sql
SELECT provider_id, account_id, count(*)
FROM account
GROUP BY provider_id, account_id
HAVING count(*) > 1;
```

If the query returns rows, verify ownership using the original issuer and user IDs. Assign separate provider IDs to distinct identity providers in both the account records and provider configuration. Once the query returns no rows, replace the unique constraint with `(provider_id, account_id)` and drop `issuer` in your application migration.

The example server uses a new baseline for empty databases. Recreate existing example databases before applying it.
