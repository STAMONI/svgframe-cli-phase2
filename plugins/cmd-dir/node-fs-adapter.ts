import * as fs from "node:fs";
import type { DirectoryEntry, DirectoryReader } from "./directory-reader";

/**
 * Adapter in the Adapter Pattern: adapts Node's `fs.readdirSync` to `DirectoryReader`.
 */
export class NodeFsDirectoryAdapter implements DirectoryReader {
  public constructor(
    private readonly cwdProvider: () => string = () => process.cwd(),
  ) {}

  public getWorkingDirectory(): string {
    return this.cwdProvider();
  }

  public readDirectory(dirPath: string): DirectoryEntry[] {
    const dirents = fs.readdirSync(dirPath, { withFileTypes: true });
    return dirents
      .filter((d) => d.name !== "." && d.name !== "..")
      .map((d) => ({
        name: d.name,
        kind: d.isDirectory() ? "dir" : d.isFile() ? "file" : "other",
      }));
  }
}
