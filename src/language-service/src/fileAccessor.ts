/** What getFilesInFolder leaves out */
export interface FolderScanOptions {
  /** Only the files in the folder itself, not those in its subfolders */
  topLevelOnly?: boolean;
  /** Names of folders not to look in, at any depth */
  skipFolders?: ReadonlySet<string>;
}

export interface FileAccessor {
  getFileContents(fileName: string): Promise<string>;
  getFilesInFolder(subFolder: string, options?: FolderScanOptions): Promise<string[]>;
  getFilesInFolderRelativeFrom(
    subFolder: string,
    relativeFrom: string,
  ): Promise<string[]>;
  getFilesInFolderRelativeFromAsFileUri(
    subFolder: string,
    relativeFrom: string,
  ): Promise<string[]>;
  getRelativePath(relativeFrom: string, filename: string): string;
  getRelativePathAsFileUri(relativeFrom: string, filename: string): string;
  fromUriToLocalPath(uri: string): string;
}
