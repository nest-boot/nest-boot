---
"@nest-boot/database": minor
"@nest-boot/eslint": minor
---

Replace `EntityService`, `IdEntity`, `@InjectRepository`, and `getRepositoryToken` with `EntityRepository` (`load`, `loadOrFail`, `findOneOrFail`, `chunkById`), `mixinLoadBy` (`LoadablePropertyKey`, `WithLoadBy`), `@Repository(Entity)`, and `DatabaseModule.forFeature({ repositories })` / `forFeatureAsync({ repositories })` (constraining `EntityRepository`, `@Repository`, `ChunkByIdOptions`, and `IdOrEntity` to `BaseEntity`), configure `entityRepository: EntityRepository` and `findOneOrFailHandler` by default, and enforce `nest-boot/database-no-repository-lookup`, `nest-boot/database-repository-definition`, `nest-boot/database-repository-registration`, `nest-boot/database-prefer-repository` (covering all repository-provided methods), `app-structure/no-repository-export`, `entity-base-class`, and `Entry -> Service -> Repository -> Model` architectural boundaries in `@nest-boot/eslint`.
