import { NestFactory } from "@nest-boot/common";
import { Test } from "@nestjs/testing";

/**
 * Boots isolated testing modules when a database test runs multiple CLI commands in one process.
 * @returns The spy to restore after the test.
 */
export function useCommandTestingModule() {
  return vi
    .spyOn(NestFactory, "createApplicationContext")
    .mockImplementation(async (root) => {
      if (!("module" in root)) {
        throw new Error("Expected a dynamic command root module");
      }
      const app = await Test.createTestingModule({ imports: [root] }).compile();
      return await app.init();
    });
}
