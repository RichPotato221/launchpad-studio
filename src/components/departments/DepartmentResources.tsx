import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useIdentity } from "@/lib/identity";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocumentViewer, type ViewerFile } from "@/components/DocumentViewer";
import { isCompletePdfFile, resourceFileName } from "@/lib/departmentResources";
import { Download, Eye } from "lucide-react";
import { toast } from "sonner";

export function DepartmentResources({ slug }: { slug: string }) {
  const isLegal = slug === "protocol";
  const isUsheringProtocol = slug === "ushers";
  const legalCategories = ["NPC / CIPC", "NPO", "Constitution", "Governance", "Financial Audit", "Property & Land", "Contracts", "Policies", "Insurance", "Operational Compliance", "Risk Management", "Legal Matters", "Other"];
  const usheringCategories = ["Ushering resources", "Protocol guidelines", "Guest handling procedures", "Leadership service procedures", "Special event procedures", "Service-day checklists", "Communication procedures", "Emergency procedures", "Department SOPs", "Training materials", "Other"];
  const categories = isLegal ? legalCategories : usheringCategories;
  // Chairpersons and Senior Pastors both have church-wide oversight.
  const identity = useIdentity();
  const access = {
    data: identity.data
      ? {
          isChair: identity.data.roles.some((r) => r === "chairperson" || r === "senior_apostle"),
          isDepartmentMember: identity.data.approvalStatus === "approved" && (identity.data.primaryDepartment === slug || identity.data.roleRows.some((r) => r.department_slug === slug)),
          userId: identity.data.userId,
        }
      : undefined,
  };

  const docs = useQuery({
    queryKey: ["dept-resources", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("department_resources")
        .select("*")
        .eq("department_slug", slug)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState(categories[0]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ file: ViewerFile; doc: any } | null>(null);

  const downloadDoc = async (d: any) => {
    const fileName = resourceFileName(d.storage_path, d.title);
    setDownloadingId(d.id);
    try {
      if (d.storage_path) {
        const { data, error } = await supabase.storage
          .from("department-resources")
          .createSignedUrl(d.storage_path, 60, { download: fileName });
        if (error || !data?.signedUrl) throw error ?? new Error("Could not prepare download.");
        const a = document.createElement("a");
        a.href = data.signedUrl;
        a.rel = "noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      if (d.file_url) {
        window.open(d.file_url, "_blank", "noreferrer");
        return;
      }
      toast.error("No file is attached to this document.");
    } catch (err: any) {
      toast.error(err?.message ?? "Could not download this document.");
    } finally {
      setDownloadingId(null);
    }
  };

  const openViewer = async (d: any) => {
    const fileName = resourceFileName(d.storage_path, d.title);
    let url = d.file_url ?? "";
    if (d.storage_path) {
      const { data, error } = await supabase.storage
        .from("department-resources")
        .createSignedUrl(d.storage_path, 60 * 60);
      if (data?.signedUrl) url = data.signedUrl;
      else if (error && !url) {
        toast.error(error.message ?? "Could not open this document.");
        return;
      }
    }
    if (!url) {
      toast.error("No file is attached to this document.");
      return;
    }
    setViewer({
      file: { title: d.title, fileName, fileType: fileName.toLowerCase().endsWith(".pdf") ? "application/pdf" : null, url },
      doc: d,
    });
  };

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return toast.error("Choose a file first.");
    if (file.size === 0) return toast.error("That file is empty.");
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf && !(await isCompletePdfFile(file))) {
      return toast.error("This PDF looks incomplete or damaged. Please choose a complete PDF file.");
    }
    setBusy(true);
    try {
      const path = `${slug}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
      const up = await supabase.storage.from("department-resources").upload(path, file);
      if (up.error) throw up.error;
      const signed = await supabase.storage
        .from("department-resources")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      const { error } = await supabase.from("department_resources").insert({
        department_slug: slug,
        title: title || file.name,
        file_url: signed.data?.signedUrl ?? "",
        storage_path: path,
        uploaded_by: access.data?.userId ?? null,
        category: (isLegal || isUsheringProtocol) ? category : null,
        notes: (isLegal || isUsheringProtocol) ? notes.trim() || null : null,
      });
      if (error) throw error;
      toast.success("Document uploaded");
      setTitle("");
      setFile(null);
      setNotes("");
      docs.refetch();
    } catch (err: any) {
      toast.error(err.message ?? "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (d: any) => {
    if (!window.confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
    if (d.storage_path) await supabase.storage.from("department-resources").remove([d.storage_path]);
    const { error } = await supabase.from("department_resources").delete().eq("id", d.id);
    if (error) return toast.error(error.message);
    docs.refetch();
  };

  return (
    <div className="space-y-6">



      <Card className="p-6">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{isLegal ? "Legal & governance documents" : "Department documents"}</p>
        {docs.isLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
        ) : (docs.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No documents published for this department yet.</p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {(docs.data ?? []).map((d: any) => (
              <li key={d.id} className="rounded border border-border p-4">
                <button type="button" onClick={() => openViewer(d)} className="text-left font-serif text-lg hover:underline">
                  {d.title}
                </button>
                <p className="mt-1 text-xs text-muted-foreground">
                  {d.category ? `${d.category} · ` : ""}Added {new Date(d.created_at).toLocaleDateString()}
                </p>
                {d.notes && <p className="mt-2 text-sm text-muted-foreground">{d.notes}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => openViewer(d)}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    disabled={downloadingId === d.id}
                    onClick={() => downloadDoc(d)}
                  >
                    <Download className="h-3.5 w-3.5" /> {downloadingId === d.id ? "Preparing…" : "Download"}
                  </Button>
                  {access.data?.isChair && (
                    <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => remove(d)}>
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {(access.data?.isChair || ((isLegal || isUsheringProtocol) && access.data?.isDepartmentMember)) ? (
          <form onSubmit={upload} className="mt-6 grid gap-3 border-t border-border pt-6 md:grid-cols-2 md:items-end">
            <div>
              <Label htmlFor="doc-title">Title</Label>
              <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" />
            </div>
            <div>
              <Label htmlFor="doc-file">File</Label>
              <Input id="doc-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
            {(isLegal || isUsheringProtocol) && <div><Label>Category</Label><Select value={category} onValueChange={setCategory}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{categories.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>}
            {(isLegal || isUsheringProtocol) && <div><Label>Comment / notes</Label><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></div>}
            <div className="md:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button></div>
          </form>
        ) : (
          <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
            Only Chairpersons can upload documents to a department.
          </p>
        )}
      </Card>
      <DocumentViewer
        file={viewer?.file ?? null}
        open={!!viewer}
        onOpenChange={(open) => {
          if (!open) setViewer(null);
        }}
        onDownload={viewer ? () => downloadDoc(viewer.doc) : undefined}
      />
    </div>
  );
}
