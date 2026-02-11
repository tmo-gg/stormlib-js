import { describe, it, expect } from 'vitest';
import { decompress } from '../src/compression';
import { decompressSparse } from '../src/compression/sparse';
import { MPQ_COMPRESSION_ZLIB } from '../src/constants';
import pako from 'pako';

describe('Compression Dispatcher', () => {
  it('should return input unchanged when sizes match', () => {
    const input = Buffer.from([0x01, 0x02, 0x03, 0x04]);
    const result = decompress(input, 4);
    expect(result.equals(input)).toBe(true);
  });

  it('should decompress zlib data', () => {
    const original = Buffer.from('Hello, MPQ World! This is a test of zlib compression.');
    const compressed = Buffer.from(pako.deflate(original));

    // Add the compression bitmask byte (0x02 = zlib)
    const input = Buffer.concat([Buffer.from([MPQ_COMPRESSION_ZLIB]), compressed]);

    const result = decompress(input, original.length);
    expect(result.equals(original)).toBe(true);
  });

  it('should throw on unsupported compression', () => {
    const input = Buffer.from([0xFF, 0x01, 0x02]);
    expect(() => decompress(input, 10)).toThrow('Unsupported compression');
  });

  it('should throw on empty input', () => {
    expect(() => decompress(Buffer.alloc(0), 10)).toThrow('Empty input');
  });
});

describe('Sparse Decompression', () => {
  it('should decompress literal bytes', () => {
    const input = Buffer.from([0x01, 0x02, 0x03]);
    const result = decompressSparse(input, 3);
    expect(result[0]).toBe(0x01);
    expect(result[1]).toBe(0x02);
    expect(result[2]).toBe(0x03);
  });

  it('should decompress zero runs', () => {
    // 0x00, 0x05 means 5 zero bytes
    const input = Buffer.from([0x01, 0x00, 0x05, 0x02]);
    const result = decompressSparse(input, 8);
    expect(result[0]).toBe(0x01);
    // Bytes 1-5 should be zeros
    for (let i = 1; i <= 5; i++) {
      expect(result[i]).toBe(0x00);
    }
    expect(result[6]).toBe(0x02);
  });

  it('should handle literal zero (0x00, 0x00)', () => {
    const input = Buffer.from([0x01, 0x00, 0x00, 0x02]);
    const result = decompressSparse(input, 3);
    expect(result[0]).toBe(0x01);
    expect(result[1]).toBe(0x00);
    expect(result[2]).toBe(0x02);
  });
});
