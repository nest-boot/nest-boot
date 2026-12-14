import { ConfigService } from "@nest-boot/config";

/**
 * Creates an isolated provider override for tests that supply configuration values.
 * @param {Record<string, string | undefined>} values - Values available to the consumer.
 * @returns {ConfigService} A reader scoped to this fixture.
 */
export function createConfigStub(values = {}) {
  return {
    get(key, defaultValue) {
      return Object.hasOwn(values, key) && values[key] !== undefined
        ? values[key]
        : defaultValue;
    },
    getOrThrow: ConfigService.prototype.getOrThrow,
  };
}
