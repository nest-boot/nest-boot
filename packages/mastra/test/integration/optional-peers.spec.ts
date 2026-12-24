import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import { Test } from "@nestjs/testing";

import { MastraModule, MastraServerModule } from "../../src/index.js";

const imports = vi.hoisted(() => vi.fn());
vi.mock("@mastra/pg", () => {
  imports("pg");
  return {};
});
vi.mock("@mastra/clickhouse", () => {
  imports("clickhouse");
  return {};
});
vi.mock("@mastra/deployer/build", () => {
  imports("deployer");
  return {};
});

describe("optional Mastra peers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("starts the API with custom storage without loading optional adapters", async () => {
    vi.stubEnv("MASTRA_DATABASE_URL", "postgresql://localhost/example");
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", "http://localhost:8123");
    const storage = new InMemoryStore();
    const moduleRef = await Test.createTestingModule({
      imports: [
        MastraModule.forRoot({ storage }),
        MastraServerModule.forRoot({ studio: false, decorators: [] }),
      ],
    }).compile();
    try {
      await moduleRef.init();
      expect(moduleRef.get(Mastra).getStorage()?.id).toBe(storage.id);
      expect(imports).not.toHaveBeenCalled();
    } finally {
      await moduleRef.close();
    }
  });
});
