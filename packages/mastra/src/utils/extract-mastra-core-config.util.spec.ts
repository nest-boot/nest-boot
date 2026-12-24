import { z } from "zod";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { extractMastraCoreConfig } from "./extract-mastra-core-config.util.js";

describe("extractMastraCoreConfig", () => {
  it("initializes default observability and UUIDv7 IDs", async () => {
    const configService = createConfigStub({});

    const coreConfig = await extractMastraCoreConfig({}, configService);

    expect(coreConfig).not.toHaveProperty("storage");
    expect(coreConfig.observability).toBeDefined();
    expect(coreConfig.idGenerator).toBeTypeOf("function");

    const firstId = coreConfig.idGenerator?.();
    const secondId = coreConfig.idGenerator?.({
      idType: "message",
      source: "memory",
    });
    expect(z.uuidv7().safeParse(firstId).success).toBe(true);
    expect(z.uuidv7().safeParse(secondId).success).toBe(true);
    expect(firstId).not.toBe(secondId);
  });

  it("preserves an explicit idGenerator option over the default UUIDv7 generator", async () => {
    const configService = createConfigStub({});
    const customIdGenerator = vi.fn(() => "custom-id");

    const coreConfig = await extractMastraCoreConfig(
      { idGenerator: customIdGenerator },
      configService,
    );

    expect(coreConfig.idGenerator).toBe(customIdGenerator);
    expect(coreConfig.idGenerator?.()).toBe("custom-id");
  });
});
