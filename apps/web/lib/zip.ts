const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function safeEntryName(name: string): string {
  if (
    !name ||
    name.startsWith("/") ||
    name.includes("\\") ||
    /^[A-Za-z]:/.test(name) ||
    /[\u0000-\u001f]/.test(name) ||
    name.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("unsafe ZIP entry name");
  }
  return name;
}
function dosTimestamp(input?: number): {
  date: number;
  time: number;
} {
  const candidate = typeof input === "number" && Number.isFinite(input) ? new Date(input) : new Date();
  const wanted = Number.isFinite(candidate.getTime()) ? candidate : new Date();
  const year = Math.min(2107, Math.max(1980, wanted.getFullYear()));
  const bounded =
    wanted.getFullYear() === year
      ? wanted
      : new Date(year, year === 1980 ? 0 : 11, year === 1980 ? 1 : 31);
  return {
    date: ((year - 1980) << 9) | ((bounded.getMonth() + 1) << 5) | bounded.getDate(),
    time:
      (bounded.getHours() << 11) | (bounded.getMinutes() << 5) | Math.floor(bounded.getSeconds() / 2),
  };
}
export function zipStore(
  files: {
    name: string;
    data: Uint8Array;
    modifiedAt?: number;
  }[],
): Blob {
  if (files.length >= 0xffff) throw new Error("ZIP64 is required for this many entries");
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(safeEntryName(file.name));
    if (name.length > 0xffff || file.data.length > 0xffffffff)
      throw new Error("ZIP entry exceeds the store format limits");
    const crc = crc32(file.data);
    const modified = dosTimestamp(file.modifiedAt);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, modified.time, true);
    lv.setUint16(12, modified.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, file.data.length, true);
    lv.setUint32(22, file.data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    parts.push(local, file.data);
    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(12, modified.time, true);
    cv.setUint16(14, modified.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, file.data.length, true);
    cv.setUint32(24, file.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + file.data.length;
    if (offset >= 0xffffffff) throw new Error("ZIP64 is required for this archive size");
  }
  const centralSize = central.reduce((sum, c) => sum + c.length, 0);
  if (offset + centralSize >= 0xffffffff) throw new Error("ZIP64 is required for this archive size");
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, eocd] as BlobPart[], {
    type: "application/zip",
  });
}
