import {
  DefaultLogger,
  type LogContext,
  type LoggerNamespace,
  type LoggerOptions,
} from "@mikro-orm/core";
import type { Logger } from "@nestjs/common";

/** Forwards MikroORM records to the application's Nest logger. */
export class DatabaseLogger extends DefaultLogger {
  /**
   * @param options - MikroORM logging options.
   * @param logger - Nest logger bound to the Database context.
   */
  constructor(
    options: LoggerOptions,
    private readonly logger: Logger,
  ) {
    super(options);
    this.setDebugMode(this.debugMode);
  }

  /**
   * Enable query logs only. The discovery hook emits a single structured summary.
   * @param mode - Debug mode supplied by MikroORM.
   */
  override setDebugMode(mode: boolean | LoggerNamespace[]): void {
    super.setDebugMode(mode === true ? ["query"] : mode);
  }

  /**
   * Keep placeholders in SQL. The driver otherwise interpolates values before logQuery.
   * @param namespace - Log category requested by the driver.
   * @param context - Per-query logging options.
   * @returns Whether the driver should enable the category.
   */
  override isEnabled(
    namespace: LoggerNamespace,
    context?: LogContext,
  ): boolean {
    return namespace !== "query-params" && super.isEnabled(namespace, context);
  }

  /**
   * Forward enabled ORM messages, including warnings and errors.
   * @param namespace - ORM log category.
   * @param message - Message supplied by MikroORM.
   * @param context - Severity and optional label.
   */
  override log(
    namespace: LoggerNamespace,
    message: string,
    context: LogContext = {},
  ): void {
    if (this.isEnabled(namespace, context)) {
      this.write(message, { label: context.label }, context.level);
    }
  }

  /**
   * Keep SQL, parameters and execution statistics in separate fields.
   * @param context - Query details supplied by the driver.
   */
  override logQuery(context: LogContext): void {
    const namespace = context.namespace ?? "query";
    if (!this.isEnabled(namespace, context)) {
      return;
    }

    const message = namespace === "slow-query" ? "Slow query" : "Query";
    const { level, query, params, took, results, affected, label, connection } =
      context;
    this.write(
      level === "error" ? `${message} failed` : message,
      { query, params, took, results, affected, label, connection },
      level,
    );
  }

  private write(
    message: string,
    fields: LogContext,
    level: LogContext["level"],
  ): void {
    if (level === "error") {
      this.logger.error(message, fields);
    } else if (level === "warning") {
      this.logger.warn(message, fields);
    } else {
      this.logger.log(message, fields);
    }
  }
}
