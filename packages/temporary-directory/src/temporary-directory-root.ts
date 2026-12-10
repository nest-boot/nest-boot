import { mkdir, mkdtemp, mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";

/** Owns the directories allocated during one root request context. */
export class TemporaryDirectoryRoot implements AsyncDisposable {
  private directory?: ReturnType<typeof mkdtempDisposable>;
  private readonly pending = new Set<Promise<string>>();
  private closed = false;

  /**
   * Allocates a child, sharing the initial root allocation across callers.
   * @param prefix - Validated request directory name prefix.
   * @param namespace - Optional validated namespace.
   * @returns The unique child directory path.
   * @throws {Error} When the owning context has finished.
   */
  async create(prefix: string, namespace?: string): Promise<string> {
    if (this.closed) {
      throw new Error("Temporary directory context has finished");
    }
    this.directory ??= mkdtempDisposable(join(tmpdir(), prefix)).catch(
      (error: unknown) => {
        this.directory = undefined;
        throw error;
      },
    );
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
