import { EntityManager, type SessionContext } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

const SESSION = Symbol("DatabaseSession");

/** Collects the initial role and variables in root middleware before the database fork. */
export class DatabaseSession {
  /**
   * Contributes the initial database role.
   * @param role - Database role for the request.
   */
  static setRole(role: string): void {
    this.add({ role });
  }

  /**
   * Contributes application-owned session variables.
   * @param variables - Session values keyed by database setting name.
   */
  static setVariables(
    variables: NonNullable<SessionContext["variables"]>,
  ): void {
    this.add({ variables });
  }

  /**
   * Adds a contribution atomically. Each role and variable has one owner.
   * @param session - Initial role or variables to contribute.
   * @throws {Error} If the fork is already bound or a setting has multiple owners.
   */
  static add(session: SessionContext): void {
    const ctx = RequestContext.current();
    const current = ctx.get<SessionContext | null>(SESSION);
    if (current === null || ctx.parent) {
      throw new Error(
        'Configure DatabaseSession in root middleware before "database".',
      );
    }
    const { role, variables } = session;
    if (role !== undefined && current?.role !== undefined) {
      throw new Error("Database session role already configured");
    }
    if (variables) {
      // PostgreSQL setting names are case-insensitive.
      const names = new Set(
        Object.keys(current?.variables ?? {}).map((key) => key.toLowerCase()),
      );
      for (const key of Object.keys(variables)) {
        const name = key.toLowerCase();
        if (names.has(name)) {
          throw new Error(
            `Database session variable already configured: ${key}`,
          );
        }
        names.add(name);
      }
    }
    ctx.set(SESSION, {
      ...current,
      ...(role !== undefined && { role }),
      ...(variables && { variables: { ...current?.variables, ...variables } }),
    });
  }

  /**
   * Reads the pending configuration or the active manager after the fork.
   * @returns A snapshot of the current session, if configured.
   */
  static get(): SessionContext | undefined {
    const session = RequestContext.get<SessionContext | null>(SESSION);
    return structuredClone(
      session === null
        ? RequestContext.getOrThrow(EntityManager).getSessionContext()
        : session,
    );
  }

  /**
   * Seals the initial session before binding the request manager.
   * @param configured - Optional contribution from the root database options.
   * @returns The combined session for the initial fork.
   * @throws {Error} If a second initial fork is attempted.
   * @internal
   */
  static forFork(configured?: SessionContext): SessionContext | undefined {
    if (configured) {
      this.add(configured);
    }
    const session = RequestContext.get<SessionContext | null>(SESSION);
    if (session === null) {
      throw new Error("Database session already initialized");
    }
    // A null marker makes later reads follow manager replacements and child forks.
    RequestContext.set(SESSION, null);
    return session;
  }
}
