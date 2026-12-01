import { metadataRevision } from "../constants/metadata.constants.js";

/**
 * Returns version incremented whenever schema metadata changes.
 * @returns Version incremented whenever schema metadata changes.
 */
export function getZodMetadataVersion(): number {
  return metadataRevision.version;
}
