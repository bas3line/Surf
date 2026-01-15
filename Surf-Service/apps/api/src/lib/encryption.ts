/**
 * Encryption utilities for sensitive data storage
 * Uses AES-256-GCM for authenticated encryption
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const SALT_LENGTH = 32;
const KEY_LENGTH = 32;

/**
 * Get encryption key from environment or throw error
 */
function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    throw new Error("ENCRYPTION_KEY environment variable is not set");
  }
  return key;
}

/**
 * Derive a key from the master key using scrypt
 */
function deriveKey(salt: Buffer): Buffer {
  const masterKey = getEncryptionKey();
  return scryptSync(masterKey, salt, KEY_LENGTH);
}

/**
 * Encrypt a string value
 * Returns base64-encoded ciphertext with embedded salt, IV, and auth tag
 */
export function encrypt(plaintext: string): string {
  if (!plaintext) {
    return plaintext;
  }

  const salt = randomBytes(SALT_LENGTH);
  const key = deriveKey(salt);
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  // Format: salt (32 bytes) + iv (16 bytes) + authTag (16 bytes) + ciphertext
  const combined = Buffer.concat([salt, iv, authTag, encrypted]);
  return combined.toString("base64");
}

/**
 * Decrypt a string value
 * Expects base64-encoded ciphertext with embedded salt, IV, and auth tag
 */
export function decrypt(ciphertext: string): string {
  if (!ciphertext) {
    return ciphertext;
  }

  try {
    const combined = Buffer.from(ciphertext, "base64");

    // Extract components
    const salt = combined.subarray(0, SALT_LENGTH);
    const iv = combined.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const authTag = combined.subarray(
      SALT_LENGTH + IV_LENGTH,
      SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH
    );
    const encrypted = combined.subarray(SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH);

    const key = deriveKey(salt);

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  } catch (error) {
    // Log error but don't expose details
    console.error("[Encryption] Decryption failed:", error instanceof Error ? error.message : "Unknown error");
    throw new Error("Failed to decrypt data");
  }
}

/**
 * Check if a value appears to be encrypted
 * (base64 encoded with minimum expected length)
 */
export function isEncrypted(value: string): boolean {
  if (!value) return false;

  // Minimum length: salt + iv + authTag = 64 bytes = ~88 base64 chars
  if (value.length < 88) return false;

  // Check if it's valid base64
  try {
    const decoded = Buffer.from(value, "base64");
    return decoded.length >= SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH;
  } catch {
    return false;
  }
}

/**
 * Encrypt a value only if it's not already encrypted
 */
export function encryptIfNeeded(value: string): string {
  if (!value || isEncrypted(value)) {
    return value;
  }
  return encrypt(value);
}

/**
 * Decrypt a value only if it appears to be encrypted
 */
export function decryptIfNeeded(value: string): string {
  if (!value || !isEncrypted(value)) {
    return value;
  }
  return decrypt(value);
}
