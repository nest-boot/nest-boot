/** Metadata inspected before reserving a destination and its conditional S3 copy. */
export interface PreparedFileUpload {
  id: string;
  key: string;
  size: number;
  contentType: string;
  stagedUrl?: string;
  copy(): Promise<void>;
}
