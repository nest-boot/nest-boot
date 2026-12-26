const trashRetentionMs = 30 * 24 * 60 * 60 * 1000;

/** @returns The latest deletion time that is eligible for permanent cleanup. */
export function trashCutoff(): Date {
  return new Date(Date.now() - trashRetentionMs);
}
