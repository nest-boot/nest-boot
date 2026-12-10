import { lstat, mkdir, mkdtemp, mkdtempDisposable } from "node:fs/promises";
import { join, sep } from "node:path";

/** Owns the directories allocated during one root request context. */
export class TemporaryDirectoryRoot implements AsyncDisposable {
  private directory?: ReturnType<typeof mkdtempDisposable>;
  private readonly pending = new Set<Promise<string>>();
  private closed = false;

  /**
   * @param basePath - Shared parent directory under the system temporary directory.
   */
  constructor(private readonly basePath: string) {}

  /**
   * Allocates a child, sharing the initial root allocation across callers.
   * @param namespace - Optional validated namespace.
   * @returns The unique child directory path.
   * @throws {Error} When the owning context has finished.
   */
  async create(namespace?: string): Promise<string> {
    if (this.closed) {
      throw new Error("Temporary directory context has finished");
    }
    this.directory ??= this.allocateRoot().catch((error: unknown) => {
      this.directory = undefined;
      throw error;
    });
    const child = this.createChild(this.directory, namespace);
    this.pending.add(child);
    try {
      return await child;
    } finally {
      this.pending.delete(child);
    }
  }

  /**
   * Finishes pending allocations before removing the root and its children.
   */
  async [Symbol.asyncDispose](): Promise<void> {
    this.closed = true;
    if (this.pending.size) {
      await Promise.allSettled(this.pending);
    }
    if (this.directory) {
      const directory = await this.directory;
      await directory.remove();
    }
  }

  /**
   * @returns The disposable root directory.
   * @throws {Error} If the shared parent is outside the application's control.
   */
  private async allocateRoot() {
    await mkdir(this.basePath, { recursive: true, mode: 0o700 });
    const stat = await lstat(this.basePath);
    const uid = process.getuid?.();
    if (
      !stat.isDirectory() ||
      (uid !== undefined && (stat.uid !== uid || (stat.mode & 0o022) !== 0))
    ) {
      throw new Error(
        `Temporary base directory must be owned and controlled by the application user: ${this.basePath}`,
      );
    }
    return await mkdtempDisposable(`${this.basePath}${sep}`);
  }

  /**
   * @param directory - In-flight or completed root allocation.
   * @param namespace - Optional validated namespace.
   * @returns The unique child directory path.
   */
  private async createChild(
    directory: ReturnType<typeof mkdtempDisposable>,
    namespace?: string,
  ): Promise<string> {
    const { path } = await directory;
    const parent = namespace === undefined ? path : join(path, namespace);
    if (namespace !== undefined) {
      await mkdir(parent, { recursive: true });
    }
    return await mkdtemp(`${parent}${sep}`);
  }
}
