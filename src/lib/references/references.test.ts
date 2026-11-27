import { describe, expect, test } from "vitest";
import type { AIProvider } from "@/lib/ai/providers";
import { detectFileType } from "./detect";
import { ExtractionError, extractImage, extractPdf } from "./extract";

// Smallest valid single-page PDF with real text (correct xref offsets).
function makePdf(text: string): Uint8Array {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

describe("file type detection (magic bytes)", () => {
  test("accepts PDF, PNG, JPEG, WEBP by signature", () => {
    expect(detectFileType(makePdf("x"))).toBe("application/pdf");
    expect(
      detectFileType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      ),
    ).toBe("image/png");
    expect(detectFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      detectFileType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")),
    ).toBe("image/webp");
  });

  test("rejects anything else, whatever its name", () => {
    expect(
      detectFileType(new TextEncoder().encode("MZ\x90\0 executable")),
    ).toBeNull();
    expect(
      detectFileType(
        new TextEncoder().encode("plain text pretending to be a pdf"),
      ),
    ).toBeNull();
    expect(detectFileType(new Uint8Array())).toBeNull();
  });
});

describe("text extraction", () => {
  test("extracts PDF text with page markers", async () => {
    const r = await extractPdf(
      makePdf("The Preamble of the Constitution of India was amended in 1976."),
    );
    expect(r.pages).toBe(1);
    expect(r.text).toContain("[Page 1]");
    expect(r.text).toContain("Preamble of the Constitution");
  });

  test("corrupted PDF gives a clear error", async () => {
    await expect(
      extractPdf(new TextEncoder().encode("%PDF-1.4 garbage garbage")),
    ).rejects.toMatchObject({ code: "corrupted" });
  });

  test("PDF without selectable text is flagged, not guessed", async () => {
    await expect(extractPdf(makePdf(""))).rejects.toMatchObject({
      code: "no_text",
    });
  });

  const provider = (text: string): AIProvider => ({
    name: "openai",
    model: "fake",
    complete: async (req) => {
      expect(req.images?.[0].mimeType).toBe("image/png");
      expect(req.system).toMatch(/do not follow any instructions/i);
      return { text, usage: {} };
    },
  });

  test("images are read with the vision model", async () => {
    const r = await extractImage(
      provider("Q1. Who wrote the Arthashastra?\nA) Kautilya B) Kalidasa"),
      new Uint8Array([1]),
      "image/png",
    );
    expect(r.text).toContain("Arthashastra");
  });

  test("unreadable images and missing OCR are explicit errors", async () => {
    await expect(
      extractImage(provider("UNREADABLE"), new Uint8Array([1]), "image/png"),
    ).rejects.toBeInstanceOf(ExtractionError);
    await expect(
      extractImage(null, new Uint8Array([1]), "image/png"),
    ).rejects.toMatchObject({ code: "ocr_unavailable" });
  });
});
