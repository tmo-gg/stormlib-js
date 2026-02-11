/**
 * File stream abstraction for reading MPQ archives from disk.
 * Uses Node.js fs module for synchronous positioned reads.
 */

import * as fs from 'fs';

export class FileStream {
  private fd: number;
  private fileSize: bigint;
  private filePath: string;

  private constructor(fd: number, fileSize: bigint, filePath: string) {
    this.fd = fd;
    this.fileSize = fileSize;
    this.filePath = filePath;
  }

  /**
   * Open a file for reading.
   */
  static open(path: string): FileStream {
    const fd = fs.openSync(path, 'r');
    const stat = fs.fstatSync(fd);
    return new FileStream(fd, BigInt(stat.size), path);
  }

  /**
   * Read bytes at a given offset.
   *
   * @param offset - Byte offset from the beginning of the file
   * @param length - Number of bytes to read
   * @returns Buffer containing the read data
   */
  read(offset: bigint, length: number): Buffer {
    const buffer = Buffer.alloc(length);
    const bytesRead = fs.readSync(this.fd, buffer, 0, length, Number(offset));
    if (bytesRead < length) {
      return buffer.subarray(0, bytesRead);
    }
    return buffer;
  }

  /**
   * Read bytes into an existing buffer.
   */
  readInto(offset: bigint, buffer: Buffer, bufOffset: number, length: number): number {
    return fs.readSync(this.fd, buffer, bufOffset, length, Number(offset));
  }

  /**
   * Get the total file size.
   */
  getSize(): bigint {
    return this.fileSize;
  }

  /**
   * Get the file path.
   */
  getPath(): string {
    return this.filePath;
  }

  /**
   * Close the file stream.
   */
  close(): void {
    if (this.fd >= 0) {
      fs.closeSync(this.fd);
      this.fd = -1;
    }
  }
}
