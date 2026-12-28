import { CompactEncrypt, compactDecrypt, decodeProtectedHeader, base64url } from "jose";
export const BACKUP_PBES2_COUNT = 220000;
const ALG = "PBES2-HS512+A256KW";
const ENC = "A256GCM";
const TYPE = "openmindestro-backup+jwe";
const encoder = new TextEncoder();
export class BackupEncryptionError extends Error {
  readonly code:
    | "passwordRequired"
    | "passwordLength"
    | "unlockFailed"
    | "encryptedFormat"
    | "cryptoUnavailable";
  constructor(code: BackupEncryptionError["code"]) {
    super(code);
    this.code = code;
    this.name = "BackupEncryptionError";
  }
}
export function assertBackupCrypto(): void {
  const crypto = globalThis.crypto;
  if (
    !crypto?.subtle ||
    typeof crypto.getRandomValues !== "function" ||
    typeof crypto.subtle.digest !== "function" ||
    typeof crypto.subtle.deriveBits !== "function" ||
    typeof crypto.subtle.encrypt !== "function" ||
    typeof crypto.subtle.decrypt !== "function"
  ) {
    throw new BackupEncryptionError("cryptoUnavailable");
  }
}
export function validBackupPassword(password: string): boolean {
  const bytes = encoder.encode(password);
  const length = [...password].length;
  return (
    length >= 12 &&
    length <= 256 &&
    bytes.length <= 1024 &&
    new TextDecoder().decode(bytes) === password
  );
}
function header(segment: string) {
  try {
    if (!segment || segment.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error();
    const value = decodeProtectedHeader(`${segment}....`);
    if (
      value.alg !== ALG ||
      value.enc !== ENC ||
      (value.typ !== TYPE && value.typ !== "mindestro-backup+jwe") ||
      value.mbv !== 1 ||
      value.p2c !== BACKUP_PBES2_COUNT ||
      typeof value.p2s !== "string" ||
      !/^[A-Za-z0-9_-]{22}$/.test(value.p2s) ||
      base64url.decode(value.p2s).length !== 16 ||
      base64url.encode(base64url.decode(value.p2s)) !== value.p2s ||
      Object.keys(value).some((key) => !["alg", "enc", "typ", "mbv", "p2c", "p2s"].includes(key))
    )
      throw new Error();
    return value;
  } catch {
    throw new BackupEncryptionError("encryptedFormat");
  }
}
export function encryptedBackupHeader(prefix: string): boolean {
  if (prefix.trimStart().startsWith("{")) return false;
  const end = prefix.indexOf(".");
  if (end < 0) throw new BackupEncryptionError("encryptedFormat");
  header(prefix.slice(0, end));
  return true;
}
export async function encryptBackup(plaintext: Uint8Array, password: string): Promise<string> {
  assertBackupCrypto();
  if (!validBackupPassword(password)) throw new BackupEncryptionError("passwordLength");
  const secret = encoder.encode(password);
  try {
    return await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: ALG, enc: ENC, typ: TYPE, mbv: 1 })
      .setKeyManagementParameters({
        p2c: BACKUP_PBES2_COUNT,
        p2s: crypto.getRandomValues(new Uint8Array(16)),
      })
      .encrypt(secret);
  } finally {
    secret.fill(0);
  }
}
export async function decryptBackup(jwe: string, password?: string): Promise<Uint8Array> {
  assertBackupCrypto();
  const parts = jwe.split(".", 6);
  if (
    parts.length !== 5 ||
    parts.some((part) => !part || !/^[A-Za-z0-9_-]+$/.test(part)) ||
    parts[1]!.length !== 54 ||
    parts[2]!.length !== 16 ||
    parts[4]!.length !== 22
  )
    throw new BackupEncryptionError("encryptedFormat");
  header(parts[0]!);
  if (password === undefined || password === "") throw new BackupEncryptionError("passwordRequired");
  const secret = encoder.encode(password);
  try {
    if (secret.length > 1024 || new TextDecoder().decode(secret) !== password) throw new Error();
    const { plaintext } = await compactDecrypt(jwe, secret, {
      keyManagementAlgorithms: [ALG],
      contentEncryptionAlgorithms: [ENC],
      maxPBES2Count: BACKUP_PBES2_COUNT,
    });
    return plaintext;
  } catch {
    throw new BackupEncryptionError("unlockFailed");
  } finally {
    secret.fill(0);
  }
}
