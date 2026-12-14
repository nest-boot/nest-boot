/** Reads configuration by its literal environment variable name. */
export class ConfigService {
  private static sharedInstance?: ConfigService;

  private constructor() {
    try {
      process.loadEnvFile();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  /**
   * Loads the optional .env file on first access.
   * @returns The singleton used by Nest and standalone callers.
   */
  static get instance(): ConfigService {
    return (ConfigService.sharedInstance ??= new ConfigService());
  }

  /**
   * Reads from the shared service without Nest injection.
   * @param key - Environment variable name.
   * @param defaultValue - Optional fallback when the key is missing.
   * @returns The configured value or its fallback.
   */
  static readonly get: ConfigService["get"] = (key, defaultValue?) =>
    ConfigService.instance.get(key, defaultValue);

  /**
   * Reads a required value without Nest injection.
   * @param key - Environment variable name.
   * @param defaultValue - Optional fallback when the key is missing.
   * @returns The configured value or its fallback.
   * @throws {TypeError} When the key and fallback are missing.
   */
  static readonly getOrThrow: ConfigService["getOrThrow"] = (
    key,
    defaultValue?,
  ) => ConfigService.instance.getOrThrow(key, defaultValue);

  /**
   * Reads a value with a fallback for a missing key.
   * @template T - Expected value type.
   * @param key - Configuration key.
   * @param defaultValue - Value to return when the key is missing.
   * @returns The configured value or its fallback.
   */
  get<T>(key: string, defaultValue: T): string | T;
  /**
   * Reads a value from the configuration source.
   * @template T - Expected value type. Node environment values are strings.
   * @param key - Configuration key.
   * @param defaultValue - Optional fallback when the key is missing.
   * @returns The value, or undefined if the key is missing.
   */
  get<T = string | undefined>(
    key: string,
    defaultValue?: T,
  ): string | T | undefined;
  get<T>(key: string, defaultValue?: T): string | T | undefined {
    const value = Object.hasOwn(process.env, key)
      ? process.env[key]
      : undefined;
    return value ?? defaultValue;
  }

  /**
   * Reads a required configuration value.
   * @template T - Expected value type.
   * @param key - Configuration key.
   * @param defaultValue - Optional fallback when the key is missing.
   * @returns The configured value.
   * @throws {TypeError} When the key is missing.
   */
  getOrThrow<T = string>(key: string, defaultValue?: T): string | T {
    const value = this.get(key, defaultValue);
    if (value === undefined) {
      throw new TypeError(`Configuration key "${key}" does not exist`);
    }
    return value;
  }
}
