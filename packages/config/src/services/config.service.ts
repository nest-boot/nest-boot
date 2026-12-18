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

  /** @returns Whether the shared service is running in production. */
  static get isProduction(): boolean {
    return ConfigService.instance.isProduction;
  }

  /** @returns Whether the shared service is running in development. */
  static get isDevelopment(): boolean {
    return ConfigService.instance.isDevelopment;
  }

  /** @returns Whether the shared service is running in the testing environment. */
  static get isTesting(): boolean {
    return ConfigService.instance.isTesting;
  }

  /** @returns Whether debug mode is enabled on the shared service. */
  static get isDebug(): boolean {
    return ConfigService.instance.isDebug;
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

  /** Reads a number with a fallback for missing or invalid values. */
  static getNumber(key: string, defaultValue: number): number;
  /** Reads an optional number setting. */
  static getNumber(key: string, defaultValue?: number): number | undefined;
  static getNumber(key: string, defaultValue?: number): number | undefined {
    return ConfigService.instance.getNumber(key, defaultValue);
  }

  /**
   * Reads a required number setting.
   * @param key - Environment variable name.
   * @param defaultValue - Fallback for a missing or invalid value.
   * @returns The parsed number or its fallback.
   * @throws {TypeError} When neither is available.
   */
  static getNumberOrThrow(key: string, defaultValue?: number): number {
    return ConfigService.instance.getNumberOrThrow(key, defaultValue);
  }

  /** Reads a boolean with a fallback for missing or invalid values. */
  static getBoolean(key: string, defaultValue: boolean): boolean;
  /** Reads an optional boolean, ignoring case and surrounding whitespace. */
  static getBoolean(key: string, defaultValue?: boolean): boolean | undefined;
  static getBoolean(key: string, defaultValue?: boolean): boolean | undefined {
    return ConfigService.instance.getBoolean(key, defaultValue);
  }

  /**
   * Reads a required boolean setting.
   * @param key - Environment variable name.
   * @param defaultValue - Fallback for a missing or invalid value.
   * @returns The parsed boolean or its fallback.
   * @throws {TypeError} When neither is available.
   */
  static getBooleanOrThrow(key: string, defaultValue?: boolean): boolean {
    return ConfigService.instance.getBooleanOrThrow(key, defaultValue);
  }

  /** @returns True when NODE_ENV is "production". */
  get isProduction(): boolean {
    return this.get("NODE_ENV") === "production";
  }

  /** @returns True when NODE_ENV is "development", empty or unset. */
  get isDevelopment(): boolean {
    const env = this.get("NODE_ENV");
    return !env || env === "development";
  }

  /** @returns True when NODE_ENV is "testing". */
  get isTesting(): boolean {
    return this.get("NODE_ENV") === "testing";
  }

  /** @returns The explicit DEBUG boolean or, by default, true outside production. */
  get isDebug(): boolean {
    const debug = this.get("DEBUG");
    if (debug === "true") {
      return true;
    }
    if (debug === "false") {
      return false;
    }
    return !this.isProduction;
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

  /** Reads a number with a fallback for missing or invalid values. */
  getNumber(key: string, defaultValue: number): number;
  /** Reads an optional number setting. */
  getNumber(key: string, defaultValue?: number): number | undefined;
  getNumber(key: string, defaultValue?: number): number | undefined {
    const raw = this.get(key);
    if (!raw?.trim()) {
      return defaultValue;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : defaultValue;
  }

  /**
   * Reads a required number setting.
   * @param key - Environment variable name.
   * @param defaultValue - Fallback for a missing or invalid value.
   * @returns The parsed number or its fallback.
   * @throws {TypeError} When neither is available.
   */
  getNumberOrThrow(key: string, defaultValue?: number): number {
    const value = this.getNumber(key, defaultValue);
    if (value === undefined) {
      throw new TypeError(`Configuration key "${key}" must be a finite number`);
    }
    return value;
  }

  /** Reads a boolean with a fallback for missing or invalid values. */
  getBoolean(key: string, defaultValue: boolean): boolean;
  /** Reads an optional boolean, ignoring case and surrounding whitespace. */
  getBoolean(key: string, defaultValue?: boolean): boolean | undefined;
  getBoolean(key: string, defaultValue?: boolean): boolean | undefined {
    switch (this.get(key)?.trim().toLowerCase()) {
      case "true":
      case "1":
        return true;
      case "false":
      case "0":
        return false;
      default:
        return defaultValue;
    }
  }

  /**
   * Reads a required boolean setting.
   * @param key - Environment variable name.
   * @param defaultValue - Fallback for a missing or invalid value.
   * @returns The parsed boolean or its fallback.
   * @throws {TypeError} When neither is available.
   */
  getBooleanOrThrow(key: string, defaultValue?: boolean): boolean {
    const value = this.getBoolean(key, defaultValue);
    if (value === undefined) {
      throw new TypeError(
        `Configuration key "${key}" must be "true", "false", "1" or "0"`,
      );
    }
    return value;
  }
}
