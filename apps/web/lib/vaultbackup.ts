import { saveToDevice } from "@/lib/device-file";
import {
  decryptBackup,
  encryptBackup,
  encryptedBackupHeader,
  validBackupPassword,
  BackupEncryptionError,
  assertBackupCrypto,
} from "@/lib/backupencryption";
export const BACKUP_MAX_BYTES = 64 * 1024 * 1024;
export type BackupCell =
  | string
  | number
  | null
  | {
      hex: string;
    };
export interface VaultSnapshot {
  format: "mindestro-vault" | "openmindestro-vault";
  version: 1;
  schema: number;
  createdAt: number;
  tables: {
    name: string;
    columns: string[];
    rows: BackupCell[][];
  }[];
}
const encoder = new TextEncoder();
async function digest(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
function snapshotShape(input: unknown): asserts input is VaultSnapshot {
  const value = input as VaultSnapshot;
  if (
    !value ||
    !["mindestro-vault", "openmindestro-vault"].includes(value.format) ||
    value.version !== 1 ||
    !Number.isSafeInteger(value.schema) ||
    !Number.isSafeInteger(value.createdAt) ||
    !Array.isArray(value.tables)
  )
    throw new Error("Unsupported backup format");
  if (
    value.schema <= 0 ||
    value.createdAt <= 0 ||
    !Number.isFinite(new Date(value.createdAt).getTime())
  )
    throw new Error("Invalid backup date or schema");
  const names = new Set<string>();
  for (const table of value.tables) {
    if (
      !table ||
      typeof table.name !== "string" ||
      names.has(table.name) ||
      !Array.isArray(table.columns) ||
      !table.columns.every((c) => typeof c === "string") ||
      !Array.isArray(table.rows)
    )
      throw new Error("Invalid backup table");
    names.add(table.name);
    for (const row of table.rows)
      if (!Array.isArray(row) || row.length !== table.columns.length)
        throw new Error("Invalid backup row");
  }
  if (!["notes", "attachments", "note_revisions", "_meta"].every((name) => names.has(name)))
    throw new Error("Incomplete backup");
}
async function attachmentManifest(snapshot: VaultSnapshot) {
  const table = snapshot.tables.find((t) => t.name === "attachments")!;
  const id = table.columns.indexOf("id"),
    bytes = table.columns.indexOf("bytes");
  if (id < 0 || bytes < 0) throw new Error("Invalid attachment table");
  const manifest = [];
  const seen = new Set<string>();
  for (const row of table.rows) {
    const data = row[bytes];
    if (
      typeof row[id] !== "string" ||
      seen.has(row[id] as string) ||
      !data ||
      typeof data !== "object" ||
      typeof data.hex !== "string" ||
      !/^(?:[0-9a-f]{2})*$/.test(data.hex)
    )
      throw new Error("Invalid attachment bytes or identity");
    seen.add(row[id] as string);
    const binary = new Uint8Array(data.hex.length / 2);
    for (let i = 0; i < binary.length; i++) binary[i] = parseInt(data.hex.slice(i * 2, i * 2 + 2), 16);
    manifest.push({ id: row[id], bytes: binary.length, sha256: await digest(binary) });
  }
  return manifest;
}
export async function packVaultBackup(
  input: unknown,
  options?: {
    password: string;
  },
): Promise<Blob> {
  assertBackupCrypto();
  if (options && !validBackupPassword(options.password))
    throw new BackupEncryptionError("passwordLength");
  snapshotShape(input);
  const payload = JSON.stringify({ snapshot: input, attachments: await attachmentManifest(input) });
  const archive = JSON.stringify({
    format: "openmindestro-backup",
    version: 1,
    sha256: await digest(encoder.encode(payload)),
    payload,
  });
  const blob = new Blob([archive], { type: "application/json" });
  if (blob.size > BACKUP_MAX_BYTES) throw new Error("Backup exceeds the current 64 MiB limit");
  if (options) {
    if (Math.ceil((blob.size + 16) / 3) * 4 + 2048 > BACKUP_MAX_BYTES)
      throw new Error("Encrypted backup exceeds the current 64 MiB limit");
    const bytes = encoder.encode(archive);
    try {
      return new Blob([await encryptBackup(bytes, options.password)], { type: "application/jose" });
    } finally {
      bytes.fill(0);
    }
  }
  return blob;
}
export async function backupIsEncrypted(file: Blob): Promise<boolean> {
  assertBackupCrypto();
  if (!file.size || file.size > BACKUP_MAX_BYTES)
    throw new Error("Choose a backup file smaller than 64 MiB");
  return encryptedBackupHeader(await file.slice(0, 2048).text());
}
export async function readVaultBackup(file: Blob, password?: string): Promise<VaultSnapshot> {
  assertBackupCrypto();
  if (!file.size || file.size > BACKUP_MAX_BYTES)
    throw new Error("Choose a backup file smaller than 64 MiB");
  let contents = await file.text();
  if (encryptedBackupHeader(contents.slice(0, 2048))) {
    const bytes = await decryptBackup(contents, password);
    try {
      contents = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } finally {
      bytes.fill(0);
    }
  }
  const archive = JSON.parse(contents);
  if (
    !["mindestro-backup", "openmindestro-backup"].includes(archive?.format) ||
    archive.version !== 1 ||
    typeof archive.payload !== "string"
  )
    throw new Error("Choose a recovery backup file.");
  if ((await digest(encoder.encode(archive.payload))) !== archive.sha256)
    throw new Error("Backup checksum failed. Nothing was restored");
  const packet = JSON.parse(archive.payload);
  snapshotShape(packet?.snapshot);
  if (JSON.stringify(await attachmentManifest(packet.snapshot)) !== JSON.stringify(packet.attachments))
    throw new Error("Attachment checksum failed. Nothing was restored");
  return packet.snapshot;
}
export function downloadVaultBackup(blob: Blob) {
  return saveToDevice(
    blob,
    `openmindestro-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.om-backup`,
  );
}
