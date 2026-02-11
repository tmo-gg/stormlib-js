import { describe, it, expect } from 'vitest';
import { parseHeader } from '../src/archive/header';
import { parseListfile, parseAttributes } from '../src/archive/listfile';
import { ID_MPQ, MPQ_FORMAT_VERSION_1, MPQ_HEADER_SIZE_V1 } from '../src/constants';

describe('Header Parsing', () => {
  it('should parse a valid V1 header', () => {
    const buf = Buffer.alloc(MPQ_HEADER_SIZE_V1);

    // Write MPQ signature
    buf.writeUInt32LE(ID_MPQ, 0x00);
    buf.writeUInt32LE(MPQ_HEADER_SIZE_V1, 0x04); // header size
    buf.writeUInt32LE(0x10000, 0x08);       // archive size
    buf.writeUInt16LE(MPQ_FORMAT_VERSION_1, 0x0C); // version
    buf.writeUInt16LE(3, 0x0E);             // sector size (512 << 3 = 4096)
    buf.writeUInt32LE(0x1000, 0x10);        // hash table pos
    buf.writeUInt32LE(0x2000, 0x14);        // block table pos
    buf.writeUInt32LE(16, 0x18);            // hash table size (entries)
    buf.writeUInt32LE(8, 0x1C);             // block table size (entries)

    const header = parseHeader(buf);

    expect(header.dwID).toBe(ID_MPQ);
    expect(header.dwHeaderSize).toBe(MPQ_HEADER_SIZE_V1);
    expect(header.dwArchiveSize).toBe(0x10000);
    expect(header.wFormatVersion).toBe(MPQ_FORMAT_VERSION_1);
    expect(header.wSectorSize).toBe(3);
    expect(header.dwHashTablePos).toBe(0x1000);
    expect(header.dwBlockTablePos).toBe(0x2000);
    expect(header.dwHashTableSize).toBe(16);
    expect(header.dwBlockTableSize).toBe(8);
  });

  it('should reject invalid signature', () => {
    const buf = Buffer.alloc(MPQ_HEADER_SIZE_V1);
    buf.writeUInt32LE(0xDEADBEEF, 0x00);

    expect(() => parseHeader(buf)).toThrow('Invalid MPQ signature');
  });

  it('should reject too-small data', () => {
    const buf = Buffer.alloc(16);
    expect(() => parseHeader(buf)).toThrow('Header data too small');
  });
});

describe('Listfile Parsing', () => {
  it('should parse newline-separated file names', () => {
    const data = Buffer.from('file1.txt\r\nfile2.txt\nfile3.txt\n');
    const names = parseListfile(data);
    expect(names).toEqual(['file1.txt', 'file2.txt', 'file3.txt']);
  });

  it('should skip empty lines', () => {
    const data = Buffer.from('a.txt\n\n\nb.txt\n');
    const names = parseListfile(data);
    expect(names).toEqual(['a.txt', 'b.txt']);
  });

  it('should handle empty buffer', () => {
    const names = parseListfile(Buffer.alloc(0));
    expect(names).toEqual([]);
  });
});

describe('Attributes Parsing', () => {
  it('should parse attributes with CRC32 values', () => {
    const fileCount = 2;
    const buf = Buffer.alloc(8 + fileCount * 4);
    buf.writeUInt32LE(100, 0);  // version
    buf.writeUInt32LE(0x01, 4); // flags: CRC32 only
    buf.writeUInt32LE(0xAABBCCDD, 8);
    buf.writeUInt32LE(0x11223344, 12);

    const attrs = parseAttributes(buf, fileCount);
    expect(attrs).not.toBeNull();
    expect(attrs!.crc32s).toEqual([0xAABBCCDD, 0x11223344]);
    expect(attrs!.fileTimes).toEqual([]);
    expect(attrs!.md5s).toEqual([]);
  });

  it('should return null for wrong version', () => {
    const buf = Buffer.alloc(8);
    buf.writeUInt32LE(99, 0);
    buf.writeUInt32LE(0x01, 4);

    expect(parseAttributes(buf, 0)).toBeNull();
  });

  it('should return null for too-small buffer', () => {
    expect(parseAttributes(Buffer.alloc(4), 0)).toBeNull();
  });
});
