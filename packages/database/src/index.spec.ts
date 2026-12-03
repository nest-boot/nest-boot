import { DatabaseModule } from "./database.module.js";
import { Repository } from "./decorators/repository.decorator.js";
import { SearchableProperty } from "./decorators/searchable-property.decorator.js";
import * as publicApi from "./index.js";
import { EntityRepository } from "./repositories/entity.repository.js";
import { getDatabaseConfig } from "./utils/get-database-config.util.js";
import { mixinPosition } from "./utils/mixin-position.util.js";
import { mixinSoftDelete } from "./utils/mixin-soft-delete.util.js";
import { mixinTenant } from "./utils/mixin-tenant.util.js";
import { onFullTextCreate } from "./utils/on-full-text-create.util.js";
import { onFullTextUpdate } from "./utils/on-full-text-update.util.js";
import { tokenizer } from "./utils/tokenizer.util.js";
import { whenChanged } from "./utils/when-changed.util.js";

describe("public API", () => {
  it("exports the context-aware database module, EntityRepository, and upstream helpers", () => {
    expect(publicApi.DatabaseModule).toBe(DatabaseModule);
    expect(publicApi.EntityRepository).toBe(EntityRepository);
    expect(publicApi.Repository).toBe(Repository);
    expect(publicApi.SearchableProperty).toBe(SearchableProperty);
    expect(publicApi.onFullTextCreate).toBe(onFullTextCreate);
    expect(publicApi.onFullTextUpdate).toBe(onFullTextUpdate);
    expect(publicApi.tokenizer).toBe(tokenizer);
    expect(publicApi.whenChanged).toBe(whenChanged);
    expect(publicApi.getDatabaseConfig).toBe(getDatabaseConfig);
    expect(publicApi.mixinPosition).toBe(mixinPosition);
    expect(publicApi.mixinSoftDelete).toBe(mixinSoftDelete);
    expect(publicApi.mixinTenant).toBe(mixinTenant);
    expect(publicApi).not.toHaveProperty("EntityService");
    expect(publicApi).not.toHaveProperty("InjectRepository");
    expect(publicApi).not.toHaveProperty("getRepositoryToken");
    expect(publicApi).not.toHaveProperty("DatabaseHealthIndicator");
    expect(publicApi).not.toHaveProperty("loadConfigFromEnv");
    expect(publicApi).not.toHaveProperty("MikroOrmModule");
    expect(publicApi).not.toHaveProperty("DatabaseFeatureHostModule");
    expect(publicApi).not.toHaveProperty("DatabaseFeatureRegistry");
  });
});
