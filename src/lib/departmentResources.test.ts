import { describe, expect, it } from "vitest";
import { isCompletePdfFile, resourceFileName } from "./departmentResources";

describe("departmentResources helpers", () => {
  it("strips the folder and upload timestamp prefix from a storage path", () => {
    expect(
      resourceFileName("mens-ministry/1787849043145-Men_s_Ministry.pdf", "Men's Ministry Manual"),
    ).toBe("Men_s_Ministry.pdf");
  });

  it("falls back to a sanitized title when storage_path is missing", () => {
    expect(resourceFileName(null, "Men's Ministry Manual")).toBe("Mens Ministry Manual.pdf");
  });

  it("rejects a truncated PDF missing its %%EOF trailer", async () => {
    const truncated = new Blob(["%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n"]);
    expect(await isCompletePdfFile(truncated)).toBe(false);
  });

  it("accepts a PDF with header and %%EOF trailer", async () => {
    const complete = new Blob(["%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n"]);
    expect(await isCompletePdfFile(complete)).toBe(true);
  });
});