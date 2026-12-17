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

  /** Reads an environment string with a fallback, without Nest injection. */
  static get(key: string, defaultValue: string): string;
  /** Reads an optional environment string without Nest injection. */
  static get(key: string, defaultValue?: string): string | undefined;
  static get(key: string, defaultValue?: string): string | undefined {
    return ConfigService.instance.get(key, defaultValue);
  }

  /**
   * Reads a required value without Nest injection.
   * @param key - Environment variable name.
   * @param defaultValue - String to use when the key is missing.
   * @returns The environment string or its fallback.
   * @throws {TypeError} When both the environment value and fallback are undefined.
   */
  static getOrThrow(key: string, defaultValue?: string): string {
    return ConfigService.instance.getOrThrow(key, defaultValue);
  }

  /** Reads an environment string with a fallback for a missing key. */
  get(key: string, defaultValue: string): string;
  /** Reads an optional environment string. */
  get(key: string, defaultValue?: string): string | undefined;
  /**
   * Reads the current process environment.
   * @param key - Environment variable name.
   * @param defaultValue - String to use when the key is missing.
   * @returns The environment string or its fallback.
   */
  get(key: string, defaultValue?: string): string | undefined {
    // eslint-disable-next-line no-restricted-properties -- ConfigService owns process.env reads after loading .env.
    const env = process.env;
    const value = Object.hasOwn(env, key) ? env[key] : undefined;
    return value ?? defaultValue;
  }

  /**
   * Reads a required environment variable.
   * @param key - Environment variable name.
   * @param defaultValue - String to use when the key is missing.
   * @returns The environment string or its fallback.
   * @throws {TypeError} When both the environment value and fallback are undefined.
   */
  getOrThrow(key: string, defaultValue?: string): string {
    const value = this.get(key, defaultValue);
    if (value === undefined) {
      throw new TypeError(`Configuration key "${key}" does not exist`);
    }
    return value;
  }
}
