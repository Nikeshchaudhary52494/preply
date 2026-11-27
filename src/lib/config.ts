// Product limits in one place (shared by forms and server validation).
export const QUESTION_COUNT = { min: 5, max: 100, default: 25 } as const;

export const UPLOAD = {
  maxBytes: 8 * 1024 * 1024, // the proxy buffers request bodies up to 10 MB
  maxPdfPages: 50,
  uploadsPerHour: 20,
  mimeTypes: [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
  ] as const,
} as const;
