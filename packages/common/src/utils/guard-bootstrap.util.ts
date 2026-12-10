import process from "node:process";
import { isMainThread } from "node:worker_threads";

const attempted = Symbol.for("@nest-boot/common/NestFactory.attempted");

/**
 * Reserves the process before calling a bound upstream bootstrap method.
 * @template F - Original method type, including overloads and adapter inference.
 * @param method - A bootstrap method bound to the native NestFactory singleton.
 * @returns The guarded method.
 */
export function guardBootstrap<
  F extends (...args: never[]) => Promise<unknown>,
>(method: F): F {
  return new Proxy(method, {
    async apply(target, _receiver, args: never[]) {
      if (!isMainThread) {
        throw new Error(
          "Start the Nest application on the main thread. Use a child process for another application.",
        );
      }
      if (Object.hasOwn(process, attempted)) {
        throw new Error(
          "Nest bootstrap was already attempted in this process. Start a new process, even after app.close() or a failed bootstrap.",
        );
      }
      // Reserve synchronously across package copies. Nest metadata survives shutdown and failed startup.
      Object.defineProperty(process, attempted, { value: true });
      return await target(...args);
    },
  });
}
