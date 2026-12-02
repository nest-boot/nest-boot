/** Lifecycle of a managed object. Only ready files are available to readers. */
export enum FileStatus {
  PENDING = "pending",
  READY = "ready",
  DELETING = "deleting",
}
