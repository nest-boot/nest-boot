/** Data accepted by {@link UserFileService.uploadUserFile} and {@link WorkspaceFileService.uploadWorkspaceFile}. */
export type FileData =
  | string
  | NodeJS.ArrayBufferView
  | Iterable<string | NodeJS.ArrayBufferView>
  | AsyncIterable<string | NodeJS.ArrayBufferView>;
