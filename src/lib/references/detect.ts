// File type from magic bytes (never trust the browser-declared MIME type or extension).
export type ReferenceMime =
  "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

export function detectFileType(b: Uint8Array): ReferenceMime | null {
  const ascii = (start: number, s: string) =>
    [...s].every((c, i) => b[start + i] === c.charCodeAt(0));
  if (ascii(0, "%PDF-")) return "application/pdf";
  if (
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)
  )
    return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  return null;
}

export const EXTENSIONS: Record<ReferenceMime, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
