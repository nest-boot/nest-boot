/** Data accepted by {@link StorageService.uploadFile} and {@link StorageService.uploadTemporaryFile}. */
export type StorageFileData =
  | string
  | NodeJS.ArrayBufferView
  | Iterable<string | NodeJS.ArrayBufferView>
  | AsyncIterable<string | NodeJS.ArrayBufferView>;
