import type { CanAuthorizedSubject } from "../types/can-authorized-subject.type.js";

export interface CanMetadataEntry {
  action: string;
  subject?: CanAuthorizedSubject;
  subjectCallback?: (
    self: unknown,
    ...args: unknown[]
  ) => CanAuthorizedSubject | Promise<CanAuthorizedSubject>;
}
