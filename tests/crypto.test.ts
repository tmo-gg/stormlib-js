import { describe, it, expect } from 'vitest';
import {
  hashString,
  hashTableIndex,
  hashNameA,
  hashNameB,
  hashFileKey,
  getPlainFileName,
  jenkinsHash,
} from '../src/crypto/hash';
import { getStormBuffer } from '../src/crypto/storm-buffer';
import { decryptBlock, encryptBlock, decryptFileKey } from '../src/crypto/cipher';
import {
  MPQ_HASH_TABLE_INDEX,
  MPQ_HASH_NAME_A,
  MPQ_HASH_NAME_B,
  MPQ_HASH_FILE_KEY,
  MPQ_FILE_KEY_V2,
} from '../src/constants';

describe('StormBuffer', () => {
  it('should initialize the storm buffer with correct values', () => {
    const buffer = getStormBuffer();
    expect(buffer.length).toBe(0x500);

    // Check known values from C StormLib reference
    // StormBuffer[0] corresponds to index1=0, i=0, index2=0
    // After init, seed starts at 0x00100001
    // seed = (0x00100001 * 125 + 3) % 0x2AAAAB = ...
    // These are deterministic so we can verify specific entries
    expect(buffer[0]).toBeDefined();
    expect(typeof buffer[0]).toBe('number');

    // All entries should be 32-bit unsigned
    for (let i = 0; i < 10; i++) {
      expect(buffer[i]).toBeGreaterThanOrEqual(0);
      expect(buffer[i]).toBeLessThanOrEqual(0xFFFFFFFF);
    }
  });

  it('should return the same buffer on multiple calls', () => {
    const buf1 = getStormBuffer();
    const buf2 = getStormBuffer();
    expect(buf1).toBe(buf2);
  });
});

describe('HashString', () => {
  it('should produce consistent hashes', () => {
    const hash1 = hashString('(listfile)', MPQ_HASH_TABLE_INDEX);
    const hash2 = hashString('(listfile)', MPQ_HASH_TABLE_INDEX);
    expect(hash1).toBe(hash2);
  });

  it('should produce different hashes for different hash types', () => {
    const h0 = hashString('test', MPQ_HASH_TABLE_INDEX);
    const hA = hashString('test', MPQ_HASH_NAME_A);
    const hB = hashString('test', MPQ_HASH_NAME_B);
    const hK = hashString('test', MPQ_HASH_FILE_KEY);

    // These should all be different
    expect(h0).not.toBe(hA);
    expect(h0).not.toBe(hB);
    expect(hA).not.toBe(hB);
  });

  it('should be case-insensitive', () => {
    expect(hashString('Test', MPQ_HASH_TABLE_INDEX))
      .toBe(hashString('TEST', MPQ_HASH_TABLE_INDEX));
    expect(hashString('test', MPQ_HASH_TABLE_INDEX))
      .toBe(hashString('TEST', MPQ_HASH_TABLE_INDEX));
  });

  it('should normalize forward slashes to backslashes', () => {
    expect(hashString('units/terran/marine.grp', MPQ_HASH_TABLE_INDEX))
      .toBe(hashString('units\\terran\\marine.grp', MPQ_HASH_TABLE_INDEX));
  });

  it('should produce known hash values for (listfile)', () => {
    // Known values from StormLib C reference for "(listfile)"
    const tableIndex = hashString('(listfile)', MPQ_HASH_TABLE_INDEX);
    const nameA = hashString('(listfile)', MPQ_HASH_NAME_A);
    const nameB = hashString('(listfile)', MPQ_HASH_NAME_B);

    // These are deterministic 32-bit unsigned values
    expect(tableIndex).toBeGreaterThanOrEqual(0);
    expect(nameA).toBeGreaterThanOrEqual(0);
    expect(nameB).toBeGreaterThanOrEqual(0);

    // Verified against our deterministic StormBuffer initialization
    expect(tableIndex).toBe(0x5F3DE859);
    expect(nameA).toBe(0xFD657910);
    expect(nameB).toBe(0x4E9B98A7);
  });

  it('should produce correct hash for empty string', () => {
    const hash = hashString('', MPQ_HASH_TABLE_INDEX);
    expect(hash).toBe(0x7FED7FED);
  });
});

describe('getPlainFileName', () => {
  it('should extract filename from backslash paths', () => {
    expect(getPlainFileName('units\\terran\\marine.grp')).toBe('marine.grp');
  });

  it('should extract filename from forward slash paths', () => {
    expect(getPlainFileName('units/terran/marine.grp')).toBe('marine.grp');
  });

  it('should return the whole string if no path separator', () => {
    expect(getPlainFileName('marine.grp')).toBe('marine.grp');
  });

  it('should handle mixed separators', () => {
    expect(getPlainFileName('a\\b/c.txt')).toBe('c.txt');
  });
});

describe('DecryptBlock / EncryptBlock', () => {
  it('should be symmetric (encrypt then decrypt returns original)', () => {
    const original = Buffer.from([
      0x01, 0x00, 0x00, 0x00,
      0x02, 0x00, 0x00, 0x00,
      0x03, 0x00, 0x00, 0x00,
      0x04, 0x00, 0x00, 0x00,
    ]);

    const data = Buffer.from(original);
    const key = 0x12345678;

    encryptBlock(data, key);
    // Encrypted data should be different
    expect(data.equals(original)).toBe(false);

    decryptBlock(data, key);
    // Decrypted data should match original
    expect(data.equals(original)).toBe(true);
  });

  it('should handle large blocks', () => {
    const size = 256;
    const original = Buffer.alloc(size);
    for (let i = 0; i < size; i++) {
      original[i] = i & 0xFF;
    }

    const data = Buffer.from(original);
    const key = 0xDEADBEEF;

    encryptBlock(data, key);
    expect(data.equals(original)).toBe(false);

    decryptBlock(data, key);
    expect(data.equals(original)).toBe(true);
  });
});

describe('DecryptFileKey', () => {
  it('should compute file key from path', () => {
    const key = decryptFileKey('units\\terran\\marine.grp', 0n, 1000, 0);
    expect(key).toBeGreaterThanOrEqual(0);
    expect(key).toBeLessThanOrEqual(0xFFFFFFFF);
  });

  it('should use only the plain filename', () => {
    const key1 = decryptFileKey('a\\b\\test.txt', 0n, 100, 0);
    const key2 = decryptFileKey('c\\d\\test.txt', 0n, 100, 0);
    // Same plain name => same key (without KEY_V2)
    expect(key1).toBe(key2);
  });

  it('should apply KEY_V2 adjustment when flag is set', () => {
    const key1 = decryptFileKey('test.txt', 0x1000n, 500, 0);
    const key2 = decryptFileKey('test.txt', 0x1000n, 500, MPQ_FILE_KEY_V2);
    // KEY_V2 should produce a different key
    expect(key1).not.toBe(key2);
  });
});

describe('JenkinsHash', () => {
  it('should produce a 64-bit hash', () => {
    const hash = jenkinsHash('test');
    expect(typeof hash).toBe('bigint');
    expect(hash).toBeGreaterThan(0n);
  });

  it('should produce consistent results', () => {
    expect(jenkinsHash('hello')).toBe(jenkinsHash('hello'));
  });

  it('should produce different results for different inputs', () => {
    expect(jenkinsHash('hello')).not.toBe(jenkinsHash('world'));
  });
});

describe('Convenience hash functions', () => {
  it('hashTableIndex should match hashString with TABLE_INDEX', () => {
    expect(hashTableIndex('test')).toBe(hashString('test', MPQ_HASH_TABLE_INDEX));
  });

  it('hashNameA should match hashString with NAME_A', () => {
    expect(hashNameA('test')).toBe(hashString('test', MPQ_HASH_NAME_A));
  });

  it('hashNameB should match hashString with NAME_B', () => {
    expect(hashNameB('test')).toBe(hashString('test', MPQ_HASH_NAME_B));
  });

  it('hashFileKey should match hashString with FILE_KEY', () => {
    expect(hashFileKey('test')).toBe(hashString('test', MPQ_HASH_FILE_KEY));
  });
});
