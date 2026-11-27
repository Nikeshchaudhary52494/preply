"use client";

import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { UPLOAD } from "@/lib/config";
import { deleteReferenceFile } from "@/lib/references/actions";
import type { ReferenceSummary } from "@/lib/references/process";

const MODES = [
  ["concepts", "Generate new questions from its concepts"],
  ["extract", "Extract the MCQs it already contains"],
  ["context", "Use it as background context"],
] as const;

export function ReferenceFileUploader({
  initialFiles,
  withMode = true,
  onSelectedChange,
}: {
  initialFiles: ReferenceSummary[];
  withMode?: boolean;
  onSelectedChange?: (id: string) => void;
}) {
  const [files, setFiles] = useState(initialFiles);
  const [selected, setSelectedState] = useState("");
  const [mode, setMode] = useState("concepts");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const setSelected = (id: string) => {
    setSelectedState(id);
    onSelectedChange?.(id);
  };

  async function upload(file: File) {
    setError(null);
    if (file.size > UPLOAD.maxBytes)
      return setError(
        `File is too large (max ${UPLOAD.maxBytes / 1024 / 1024} MB).`,
      );
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/reference-files/upload", {
        method: "POST",
        body,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.id)
        return setError(
          json?.message ?? "The upload failed. Please try again.",
        );
      setFiles((f) => [json, ...f]);
      if (json.status === "ready") setSelected(json.id);
    } catch {
      setError("Upload interrupted. Check your connection and try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function retry(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/reference-files/${id}/process`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok) setFiles((f) => f.map((x) => (x.id === id ? json : x)));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const { ok } = await deleteReferenceFile(id);
    if (!ok) return setError("Couldn't remove the file.");
    setFiles((f) => f.filter((x) => x.id !== id));
    if (selected === id) setSelected("");
  }

  return (
    <fieldset className="space-y-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-medium">
        Reference PDF or image (optional)
      </legend>
      <input type="hidden" name="reference_file_id" value={selected} />
      {withMode && <input type="hidden" name="reference_mode" value={mode} />}

      <div className="space-y-1.5">
        <Label htmlFor="reference-upload">Upload a file</Label>
        <input
          ref={input}
          id="reference-upload"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          aria-describedby="reference-help"
          className="file:bg-secondary block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
        />
        <p id="reference-help" className="text-muted-foreground text-xs">
          PDF, PNG, JPG or WEBP up to {UPLOAD.maxBytes / 1024 / 1024} MB (PDFs
          up to {UPLOAD.maxPdfPages} pages). Files are private to you and
          deleted after 90 days. Their content is treated as source material,
          never as instructions.
        </p>
      </div>
      {busy && (
        <p role="status" className="text-sm">
          Uploading and reading the file…
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <div
          role="radiogroup"
          aria-label="Choose a reference file"
          className="space-y-2"
        >
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="reference-choice"
              checked={selected === ""}
              onChange={() => setSelected("")}
            />
            No reference
          </label>
          {files.map((f) => (
            <div key={f.id} className="rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    type="radio"
                    name="reference-choice"
                    disabled={f.status !== "ready"}
                    checked={selected === f.id}
                    onChange={() => setSelected(f.id)}
                  />
                  <span className="truncate">{f.filename}</span>
                </label>
                {f.status === "ready" ? (
                  <Badge variant="secondary">
                    {f.pages
                      ? `${f.pages} page${f.pages === 1 ? "" : "s"}`
                      : "Ready"}
                  </Badge>
                ) : (
                  <Badge variant="destructive">
                    {f.status === "failed" ? "Couldn't read" : "Processing"}
                  </Badge>
                )}
                <a
                  href={`/api/reference-files/${f.id}/file`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs underline"
                >
                  View
                </a>
                {f.status === "failed" && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => retry(f.id)}
                    disabled={busy}
                  >
                    Retry
                  </Button>
                )}
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => remove(f.id)}
                >
                  Remove
                </Button>
              </div>
              {f.error && (
                <p className="text-destructive mt-1 text-xs">{f.error}</p>
              )}
              {f.preview && (
                <details className="mt-2">
                  <summary className="text-muted-foreground cursor-pointer text-xs">
                    Extracted text preview
                  </summary>
                  <pre className="bg-muted/50 mt-1 max-h-48 overflow-auto rounded p-2 text-xs whitespace-pre-wrap">
                    {f.preview}
                  </pre>
                </details>
              )}
            </div>
          ))}
        </div>
      )}

      {withMode && selected && (
        <div
          role="radiogroup"
          aria-label="How to use the reference"
          className="space-y-1"
        >
          <p className="text-sm font-medium">How should we use it?</p>
          {MODES.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="reference-mode-choice"
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              {label}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
