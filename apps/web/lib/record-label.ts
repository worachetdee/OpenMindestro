export function recordLabel(value: string) {
  return Array.from(
    value
      .replace(/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069\s]+/gu, " ")
      .replace(/[[\]_*<>~\x60\\]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
      .trim(),
  )
    .slice(0, 160)
    .join("");
}
