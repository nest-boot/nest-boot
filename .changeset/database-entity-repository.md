---
"@nest-boot/database": minor
"@nest-boot/eslint": minor
---

Replace `EntityService`, `IdEntity`, `@InjectRepository`, and `getRepositoryToken` with `EntityRepository` (`load`, `loadOrFail`, `findOneOrFail`, `chunkById`), `mixinLoad` (`LoadablePropertyKey`, `WithLoad`), `@Repository(Entity)`, and `DatabaseModule.forFeature({ repositories })` / `forFeatureAsync({ repositories })` (constraining `EntityRepository`, `@Repository`, `ChunkByIdOptions`, and `IdOrEntity` to `BaseEntity`), configure `entityRepository: EntityRepository` and `findOneOrFailHandler` by default, and enforce `nest-boot/database-no-repository-lookup` alongside `Entry -> Service -> Repository -> Model` architectural boundaries in `@nest-boot/eslint`.
