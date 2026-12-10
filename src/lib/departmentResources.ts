const PDF_HEADER = "%PDF-";
const PDF_EOF = "%%EOF";

/** Extract a clean download filename from a department resource storage path. */
export function resourceFileName(storagePath: string | null | undefined, title: string): string {
  const raw = storagePath?.split("/").pop()?.replace(/^\d+-/, "").trim();
  if (raw) return raw;
  const cleanTitle = title.trim().replace(/[^\w.\- ]+/g, "") || "document";
  return /\.[a-z0-9]{2,5}$/i.test(cleanTitle) ? cleanTitle : `${cleanTitle}.pdf`;
}

/** Verify a PDF has both a %PDF- header and a trailing %%EOF marker so truncated uploads are caught. */
export async function isCompletePdfFile(file: Blob): Promise<boolean> {
  if (file.size < 16) return false;
  const head = await file.slice(0, 8).text();
  const tail = await file.slice(Math.max(0, file.size - 2048)).text();
  return head.startsWith(PDF_HEADER) && tail.includes(PDF_EOF);
}