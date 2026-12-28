"use client";

const maxBytes = 10 * 1024 * 1024;

/** Reports a wrong file on the field itself, before anything is uploaded. */
export function TranscriptInput() {
  return <input id="transcript" name="transcript" type="file" accept="application/pdf,.pdf" required onChange={event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.setCustomValidity(!file ? "" : file.type !== "application/pdf" ? "Transkriptini PDF olarak yükle."
      : file.size > maxBytes ? "Dosya 10 MB'tan büyük. Daha küçük bir PDF yükle." : "");
    if (file) input.reportValidity();
  }} />;
}
