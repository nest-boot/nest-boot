import type {
  ExpandScalar,
  FilterObject,
  ObjectQuery,
  Primary,
} from "@mikro-orm/core";

import type { File } from "../entities/file.entity.js";
import type { UserFile } from "../entities/user-file.entity.js";
import type { WorkspaceFile } from "../entities/workspace-file.entity.js";

type UnmappedFileField<TFile extends File> = TFile extends WorkspaceFile
  ? "user"
  : TFile extends UserFile
    ? "workspace" | "createdBy" | "lastModifiedBy"
    : never;

/** MikroORM criteria limited to fields mapped by the selected file entity. */
export type ScopedFileWhere<TFile extends File> =
  | NonNullable<ExpandScalar<Primary<File>>>
  | ScopedFileWhere<TFile>[]
  | (FilterObject<File> &
      Pick<ObjectQuery<TFile>, "$in" | "$nin" | "$eq" | "$ne"> &
      Partial<Record<UnmappedFileField<TFile>, never>> & {
        kind?: TFile["kind"];
        $and?: ScopedFileWhere<TFile>[];
        $or?: ScopedFileWhere<TFile>[];
        $not?: ScopedFileWhere<TFile>;
      });
