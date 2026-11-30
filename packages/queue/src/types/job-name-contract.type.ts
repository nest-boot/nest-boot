import type { Conflicts } from "./conflicts.type.js";
import type { ProcessMethodName } from "./process-method-name.type.js";

/** Collision diagnostics are part of the Queue decorator's class constraint. */
export type JobNameContract<Names extends string> = [
  {
    [N in Names]: [Conflicts<Names, N>] extends [never]
      ? never
      : `Jobs "${N}" and "${Conflicts<Names, N>}" both map to ${ProcessMethodName<N>}`;
  }[Names],
] extends [never]
  ? unknown
  : {
      readonly "Conflicting job handler names": {
        [N in Names]: [Conflicts<Names, N>] extends [never]
          ? never
          : `Jobs "${N}" and "${Conflicts<Names, N>}" both map to ${ProcessMethodName<N>}`;
      }[Names];
    };
