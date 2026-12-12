import type { ExpandScalar, ObjectQuery, Primary } from "@mikro-orm/core";

import type { File } from "../entities/file.entity.js";
import type { UserFile } from "../entities/user-file.entity.js";
import type { WorkspaceFile } from "../entities/workspace-file.entity.js";

type FileCriteria<Excluded extends keyof File> =
  | NonNullable<ExpandScalar<Primary<File>>>
  | FileCriteria<Excluded>[]
  | (ObjectQuery<File> &
      Partial<Record<Excluded, never>> & {
        $and?: FileCriteria<Excluded>[];
        $or?: FileCriteria<Excluded>[];
        $not?: FileCriteria<Excluded>;
      });

/** MikroORM criteria limited to the fields mapped by the selected file subtype. */
export type ScopedFileWhere<TFile extends File> = FileCriteria<
  TFile extends WorkspaceFile
    ? "user"
    : TFile extends UserFile
      ? "workspace" | "createdBy" | "lastModifiedBy"
      : never
>;
