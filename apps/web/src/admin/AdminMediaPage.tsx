import { useCallback, useEffect, useMemo, useState, useRef, type DragEvent, type FormEvent } from "react";
import { Check, Copy, ImagePlus, LoaderCircle, RefreshCw, Search, Upload, X } from "lucide-react";

import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";

type MediaStatus = "draft" | "approved" | "archived";
type MediaVisibility = "private" | "pending" | "published" | "archived";

type MediaAsset = {
  id: number;
  title: string;
  category: string;
  status: MediaStatus;
  visibility: MediaVisibility;
  fileUrl: string;
  mimeType: string | null;
  fileSize: number | null;
  createdAt: string;
};

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

// Same base URL your apiRequest helper uses. Used for the authenticated preview fetch.
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
const API_ORIGIN = /^https?:\/\//.test(API_BASE) ? new URL(API_BASE).origin : window.location.origin;

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PAGE_SIZE = 12;

const visibilityStyles: Record<MediaVisibility, string> = {
  private: "bg-gray-100 text-gray-700",
  pending: "bg-amber-50 text-amber-800",
  published: "bg-green-50 text-green-800",
  archived: "bg-slate-100 text-slate-600",
};

function label(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatSize(bytes: number | null) {
  if (!bytes) return "Unknown size";
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "Only JPEG, PNG or WebP images are allowed.";
  if (file.size > MAX_BYTES) return `That file is ${formatSize(file.size)}. The limit is 8 MB.`;
  return null;
}

// Drafts and private files are not served publicly, so previews are fetched with the admin token.
function Thumbnail({ asset, token }: { asset: MediaAsset; token: string | null | undefined }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    (async () => {
      try {
        const response = await fetch(`${API_BASE}/media/admin/file/${asset.id}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.ok) return;
        objectUrl = URL.createObjectURL(await response.blob());
        setSrc(objectUrl);
      } catch {
        /* keep the icon fallback */
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [asset.id, token]);

  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#edf6f0] text-[#087443]">
      {src ? <img src={src} alt={asset.title} className="h-full w-full object-cover" /> : <ImagePlus size={20} aria-hidden="true" />}
    </span>
  );
}

export default function AdminMediaPage() {
  const { token, user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const isMediaTeam = user?.role === "media_team";
  const canPublish = !isMediaTeam;

  const loadAssets = useCallback(
    async (signal?: AbortSignal) => {
      setError("");
      try {
        const response = await apiRequest<ApiEnvelope<MediaAsset[]>>("/media/admin/all", { token, signal });
        setAssets(response.data ?? []);
      } catch (loadError) {
        if (signal?.aborted) return;
        setError(loadError instanceof Error ? loadError.message : "Unable to load media assets.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void loadAssets(controller.signal);
    return () => controller.abort();
  }, [loadAssets]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => setVisibleCount(PAGE_SIZE), [query, categoryFilter, statusFilter, visibilityFilter]);

  const categories = useMemo(() => Array.from(new Set(assets.map((asset) => asset.category))).sort(), [assets]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assets.filter(
      (asset) =>
        (!term || asset.title.toLowerCase().includes(term)) &&
        (categoryFilter === "all" || asset.category === categoryFilter) &&
        (statusFilter === "all" || asset.status === statusFilter) &&
        (visibilityFilter === "all" || asset.visibility === visibilityFilter),
    );
  }, [assets, query, categoryFilter, statusFilter, visibilityFilter]);

  const hasFilters = query || categoryFilter !== "all" || statusFilter !== "all" || visibilityFilter !== "all";

  function clearFile() {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function selectFile(next: File | null) {
    setError("");
    if (!next) return clearFile();
    const problem = validateFile(next);
    if (problem) {
      setError(problem);
      return clearFile();
    }
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    if (fileInputRef.current) {
      const transfer = new DataTransfer();
      transfer.items.add(dropped);
      fileInputRef.current.files = transfer.files;
    }
    selectFile(dropped);
  }

  async function uploadAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose an image to upload.");
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("file", file);
    setUploading(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("/media/upload", { method: "POST", token, body: formData });
      form.reset();
      clearFile();
      setMessage("Uploaded as a private draft. Approve and publish it when it is ready.");
      await loadAssets();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload media.");
    } finally {
      setUploading(false);
    }
  }

  async function updateAsset(asset: MediaAsset, patch: Partial<Pick<MediaAsset, "status" | "visibility">>) {
    if (patch.visibility === "published" && (patch.status ?? asset.status) !== "approved") {
      setError("Approve this asset before publishing it.");
      return;
    }
    const previous = assets;
    setError("");
    setPendingIds((ids) => new Set(ids).add(asset.id));
    setAssets((current) => current.map((item) => (item.id === asset.id ? { ...item, ...patch } : item)));
    try {
      await apiRequest(`/media/${asset.id}`, { method: "PATCH", token, body: JSON.stringify(patch) });
      setMessage(`"${asset.title}" updated.`);
      await loadAssets();
    } catch (updateError) {
      setAssets(previous);
      setError(updateError instanceof Error ? updateError.message : "Unable to update media asset.");
    } finally {
      setPendingIds((ids) => {
        const next = new Set(ids);
        next.delete(asset.id);
        return next;
      });
    }
  }

  async function copyUrl(asset: MediaAsset) {
    try {
      await navigator.clipboard.writeText(new URL(asset.fileUrl, API_ORIGIN).href);
      setCopiedId(asset.id);
      window.setTimeout(() => setCopiedId((id) => (id === asset.id ? null : id)), 1800);
    } catch {
      setError("Unable to copy the link. Copy it manually from the browser.");
    }
  }

  function resetFilters() {
    setQuery("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setVisibilityFilter("all");
  }

  const selectClass = "rounded-md border border-[#dfe8e1] bg-white px-3 py-2.5 text-sm text-[#17251d] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-bold tracking-widest text-[#087443]">CONTENT MANAGEMENT</p>
          <h1 className="text-2xl font-bold text-[#17251d] sm:text-3xl">Media vault</h1>
          <p className="mt-2 text-sm text-gray-500">Uploads are private drafts until they are approved and published.</p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            void loadAssets();
          }}
          className="inline-flex items-center gap-2 rounded-md border border-[#dfe8e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#345143] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </header>

      {error && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button>
        </p>
      )}
      {message && (
        <p role="status" className="flex items-start justify-between gap-3 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{message}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setMessage("")}><X size={16} /></button>
        </p>
      )}

      <form onSubmit={(event) => void uploadAsset(event)} className="grid gap-4 rounded-lg border border-[#e8eee9] bg-white p-5 lg:grid-cols-[1fr_0.6fr_1.4fr_auto] lg:items-end">
        <label className="text-xs font-semibold text-gray-600">
          Title
          <input name="title" required minLength={2} maxLength={200} className="mt-2 w-full rounded-md border border-[#dfe8e1] px-3 py-2.5 text-sm font-normal focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]" />
        </label>
        <label className="text-xs font-semibold text-gray-600">
          Category
          <select name="category" className={`${selectClass} mt-2 w-full font-normal`}>
            <option value="image">Image</option>
            <option value="flyer">Flyer</option>
            <option value="logo">Logo</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer items-center gap-3 rounded-md border border-dashed px-3 py-2.5 text-xs font-semibold text-gray-600 transition-colors focus-within:ring-2 focus-within:ring-[#087443] ${dragging ? "border-[#087443] bg-[#edf6f0]" : "border-[#c9d8cd]"}`}
        >
          {previewUrl ? <img src={previewUrl} alt="Selected file preview" className="h-10 w-10 rounded object-cover" /> : <ImagePlus size={20} className="text-[#087443]" aria-hidden="true" />}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{file ? file.name : "Drop an image here or browse"}</span>
            <span className="block font-normal text-gray-500">{file ? formatSize(file.size) : "JPEG, PNG or WebP, up to 8 MB"}</span>
          </span>
          {file && (
            <button type="button" aria-label="Remove selected file" onClick={(event) => { event.preventDefault(); clearFile(); }} className="text-gray-500 hover:text-red-600">
              <X size={16} />
            </button>
          )}
          <input ref={fileInputRef} name="file" type="file" accept={ALLOWED_TYPES.join(",")} className="sr-only" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} />
        </label>
        <button disabled={uploading || !file} className="inline-flex items-center justify-center gap-2 rounded-md bg-[#087443] px-4 py-2.5 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2 disabled:opacity-60">
          {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />} {uploading ? "Uploading" : "Upload"}
        </button>
      </form>

      <section className="overflow-hidden rounded-lg border border-[#e8eee9] bg-white" aria-busy={loading}>
        <div className="flex flex-col gap-3 border-b border-[#edf0ed] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm font-semibold text-[#17251d]">
            {filtered.length === assets.length ? `${assets.length} assets` : `${filtered.length} of ${assets.length} assets`}
          </p>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles" aria-label="Search media by title" className={`${selectClass} w-44 pl-9`} />
            </div>
            <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={selectClass}>
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category} value={category}>{label(category)}</option>)}
            </select>
            <select aria-label="Filter by review status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={selectClass}>
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="approved">Approved</option>
              <option value="archived">Archived</option>
            </select>
            <select aria-label="Filter by visibility" value={visibilityFilter} onChange={(event) => setVisibilityFilter(event.target.value)} className={selectClass}>
              <option value="all">All visibility</option>
              <option value="private">Private</option>
              <option value="pending">Pending</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {loading && !assets.length ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-gray-500"><LoaderCircle size={17} className="animate-spin" /> Loading media</div>
        ) : filtered.length ? (
          <>
            <div className="divide-y divide-[#edf0ed]">
              {filtered.slice(0, visibleCount).map((asset) => {
                const busy = pendingIds.has(asset.id);
                const isLive = asset.status === "approved" && asset.visibility === "published";
                return (
                  <article key={asset.id} aria-busy={busy} className={`flex flex-col gap-4 px-5 py-4 transition-opacity sm:flex-row sm:items-center sm:justify-between ${busy ? "opacity-60" : ""}`}>
                    <div className="flex min-w-0 items-center gap-3">
                      <Thumbnail asset={asset} token={token} />
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-[#17251d]">{asset.title}</h2>
                        <p className="mt-1 text-xs text-gray-500">
                          {label(asset.category)} · {asset.mimeType ?? "File"} · {formatSize(asset.fileSize)} · {formatDate(asset.createdAt)}
                        </p>
                        <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${visibilityStyles[asset.visibility]}`}>{label(asset.visibility)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="text-[10px] font-semibold uppercase text-gray-500">
                        Review status
                        <select disabled={isMediaTeam || busy} value={asset.status} onChange={(event) => void updateAsset(asset, { status: event.target.value as MediaStatus })} className="mt-1 block rounded-md border border-[#dfe8e1] bg-white px-2.5 py-2 text-xs text-[#17251d] disabled:bg-gray-100">
                          <option value="draft">Draft</option>
                          <option value="approved">Approved</option>
                          <option value="archived">Archived</option>
                        </select>
                      </label>
                      <label className="text-[10px] font-semibold uppercase text-gray-500">
                        Visibility
                        <select disabled={!canPublish || busy} value={asset.visibility} onChange={(event) => void updateAsset(asset, { visibility: event.target.value as MediaVisibility })} className="mt-1 block rounded-md border border-[#dfe8e1] bg-white px-2.5 py-2 text-xs text-[#17251d] disabled:bg-gray-100">
                          <option value="private">Private</option>
                          <option value="pending">Pending</option>
                          <option value="published">Published</option>
                          <option value="archived">Archived</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={!isLive}
                        title={isLive ? undefined : "The public link works only after the image is approved and published."}
                        onClick={() => void copyUrl(asset)}
                        aria-label={`Copy public link for ${asset.title}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#dfe8e1] px-2.5 py-2 text-xs font-semibold text-[#345143] hover:bg-[#f4f9f5] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {copiedId === asset.id ? <Check size={14} className="text-[#087443]" /> : <Copy size={14} />} {copiedId === asset.id ? "Copied" : "Copy link"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            {filtered.length > visibleCount && (
              <div className="border-t border-[#edf0ed] p-4 text-center">
                <button type="button" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} className="rounded-md border border-[#dfe8e1] px-4 py-2 text-sm font-semibold text-[#345143] hover:bg-[#f4f9f5]">
                  Show more ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="px-5 py-14 text-center text-sm text-gray-500">
            {hasFilters ? (
              <>No media matches these filters. <button type="button" onClick={resetFilters} className="font-semibold text-[#087443] underline">Clear filters</button></>
            ) : (
              "No media yet. Upload your first image above."
            )}
          </div>
        )}
      </section>
    </div>
  );
}