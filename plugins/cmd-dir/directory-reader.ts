/**
 * Target interface in the Adapter Pattern.
 */
export type EntryKind = "dir" | "file" | "other";

export interface DirectoryEntry {
  readonly name: string;
  readonly kind: EntryKind;
}

export interface DirectoryReader {
  getWorkingDirectory(): string;
  readDirectory(dirPath: string): DirectoryEntry[];
}
