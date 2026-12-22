# Query optimization

1. **Measure one request.** Record latency, query count and repeated SQL in [database logs](install-and-cli.md). Enable `debug: true` locally to catch fast queries repeated per row. Count each execution once even if both `Query` and `Slow query` appear. Redact `params` before sharing.
2. **Inspect the plan.** Reproduce the generated SQL with representative bindings, data volume and the same [RLS role and session](../../nest-boot-row-level-security/SKILL.md). Start with [`EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html). `ANALYZE` executes the statement. Use it on safe reads in a test database. Compare estimated and actual rows, multiply actual rows by `loops` for repeated work, and check buffer reads and disk sorts.
3. **Reduce work.** For N+1, batch concurrent [repository reads](repositories-and-services.md) with `load` or `loadBy`. For [GraphQL relations](../../nest-boot-graphql/references/inputs-enums-and-relations.md), use `ref.load({ dataloader: true })`. Select only needed `fields`. Use stable cursor ordering with a unique tie-breaker for deep pages and `chunkById` for batch jobs.
4. **Check existing indexes.** Match equality filters and sort order to existing indexes before adding one. For the project manager query below, check whether PostgreSQL scans the unique `(workspace_id, number)` index backward and stops after 20 rows.

   ```sql
   EXPLAIN (ANALYZE, BUFFERS)
   SELECT id, number, title FROM issue
   WHERE workspace_id = $1
   ORDER BY number DESC LIMIT 20;
   ```

5. **Verify the change.** Repeat the same request several times under comparable conditions. Compare latency, query count and buffer reads. Confirm identical rows, order, page boundaries and workspace visibility.
