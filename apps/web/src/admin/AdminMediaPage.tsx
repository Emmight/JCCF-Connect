import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  Check,
  Copy,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Search,
  Upload,
  X,
  Images,
  SlidersHorizontal,
  ExternalLink,
} from "lucide-react";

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

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PAGE_SIZE = 12;
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
const UPLOAD_FOLDER = (import.meta.env.VITE_CLOUDINARY_FOLDER as string | undefined) ?? "";
const cloudinaryReady = Boolean(CLOUD_NAME && UPLOAD_PRESET);

const visibilityStyles: Record<MediaVisibility, string> = {
  private: "border-gray-200 bg-gray-100 text-gray-700",
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  published: "border-green-200 bg-green-50 text-green-800",
  archived: "border-slate-200 bg-slate-100 text-slate-600",
};

const statusStyles: Record<MediaStatus, string> = {
  draft: "border-gray-200 bg-gray-50 text-gray-700",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
  archived: "border-slate-200 bg-slate-100 text-slate-600",
};

function label(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatSize(bytes: number | null) {
  if (!bytes) return "Unknown size";
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1024)} KB`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "Only JPEG, PNG or WebP images are allowed.";
  if (file.size > MAX_BYTES) return `That file is ${formatSize(file.size)}. The limit is 8 MB.`;
  return null;
}

function optimizeCloudinaryUrl(url: string, width = 480, height = 320) {
  if (!url.includes("res.cloudinary.com") || url.includes("/c_fill,")) return url;
  return url.replace(
    "/upload/",
    `/upload/c_fill,g_auto,w_${width},h_${height},f_auto,q_auto/`,
  );
}

type CloudinaryResult = {
  secure_url: string;
  public_id: string;
  bytes?: number;
  format?: string;
  resource_type?: string;
};

function uploadToCloudinary(file: File, onProgress: (percent: number) => void) {
  const request = new XMLHttpRequest();

  const promise = new Promise<CloudinaryResult>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", UPLOAD_PRESET as string);
    if (UPLOAD_FOLDER) body.append("folder", UPLOAD_FOLDER);

    request.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    request.onload = () => {
      try {
        const response = JSON.parse(request.responseText) as CloudinaryResult & {
          error?: { message?: string };
        };
        if (request.status >= 200 && request.status < 300 && response.secure_url) {
          resolve(response);
        } else {
          reject(new Error(response.error?.message ?? "Cloudinary upload failed. Please try again."));
        }
      } catch {
        reject(new Error("Unable to read Cloudinary's response. Please try again."));
      }
    };

    request.onerror = () => reject(new Error("Network error while uploading. Check your connection."));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    request.send(body);
  });

  return { promise, abort: () => request.abort() };
}

/** Cloudinary URLs are directly previewable; older/local media still use the authenticated endpoint. */
function Thumbnail({ asset, token }: { asset: MediaAsset; token: string | null | undefined }) {
  const [src, setSrc] = useState<string | null>(
    asset.fileUrl?.startsWith("https://") ? optimizeCloudinaryUrl(asset.fileUrl, 160, 160) : null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (asset.fileUrl?.startsWith("https://")) {
      setSrc(optimizeCloudinaryUrl(asset.fileUrl, 160, 160));
      return;
    }
    if (!token) {
      setSrc(null);
      return;
    }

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
        // Keep the fallback icon.
      }
    })();

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [asset.id, asset.fileUrl, token]);

  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#edf6f0] text-[#087443] ring-1 ring-[#e1eee5]">
      {src && !failed ? (
        <img
          src={src}
          alt={asset.title}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <ImagePlus size={22} aria-hidden="true" />
      )}
    </div>
  );
}

export default function AdminMediaPage() {
  const { token, user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<(() => void) | null>(null);

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("image");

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
        const response = await apiRequest<ApiEnvelope<MediaAsset[]>>("/media/admin/all", {
          token,
          signal,
        });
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

  useEffect(() => () => uploadAbortRef.current?.(), []);

  const categories = useMemo(
    () => Array.from(new Set(assets.map((asset) => asset.category))).sort(),
    [assets],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assets.filter(
      (asset) =>
        (!term ||
          asset.title.toLowerCase().includes(term) ||
          asset.category.toLowerCase().includes(term)) &&
        (categoryFilter === "all" || asset.category === categoryFilter) &&
        (statusFilter === "all" || asset.status === statusFilter) &&
        (visibilityFilter === "all" || asset.visibility === visibilityFilter),
    );
  }, [assets, query, categoryFilter, statusFilter, visibilityFilter]);

  const stats = useMemo(
    () => ({
      total: assets.length,
      published: assets.filter((asset) => asset.visibility === "published").length,
      pending: assets.filter((asset) => asset.visibility === "pending").length,
      drafts: assets.filter((asset) => asset.status === "draft").length,
    }),
    [assets],
  );

  const hasFilters =
    Boolean(query) ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    visibilityFilter !== "all";

  function clearFile() {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function selectFile(next: File | null) {
    setError("");
    if (!next) {
      clearFile();
      return;
    }
    const problem = validateFile(next);
    if (problem) {
      setError(problem);
      clearFile();
      return;
    }
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function uploadAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim() || title.trim().length < 2) {
      setError("Enter a title with at least 2 characters.");
      return;
    }
    if (!file) {
      setError("Choose an image to upload.");
      return;
    }
    if (!cloudinaryReady) {
      setError(
        "Cloudinary is not configured. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET to your frontend environment, then restart the app.",
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError("");
    setMessage("");

    try {
      // 1. Upload the image directly to Cloudinary.
      const upload = uploadToCloudinary(file, setUploadProgress);
      uploadAbortRef.current = upload.abort;
      const cloudinaryResult = await upload.promise;
      uploadAbortRef.current = null;

      // 2. Save Cloudinary's secure URL and metadata in the media database.
      // The backend POST /media/upload route must accept this JSON payload.
      const payload = {
        title: title.trim(),
        category,
        fileUrl: cloudinaryResult.secure_url,
        publicId: cloudinaryResult.public_id,
        mimeType: file.type,
        fileSize: cloudinaryResult.bytes ?? file.size,
      };

      await apiRequest("/media/cloudinary", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setTitle("");
      setCategory("image");
      clearFile();
      setMessage("Image uploaded to Cloudinary and saved as a private draft. Approve and publish it when ready.");
      await loadAssets();
    } catch (uploadError) {
      if (uploadError instanceof DOMException && uploadError.name === "AbortError") {
        setMessage("Upload cancelled.");
      } else {
        setError(uploadError instanceof Error ? uploadError.message : "Unable to upload media.");
      }
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
      setUploadProgress(0);
    }
  }

  async function updateAsset(
    asset: MediaAsset,
    patch: Partial<Pick<MediaAsset, "status" | "visibility">>,
  ) {
    if (patch.visibility === "published" && (patch.status ?? asset.status) !== "approved") {
      setError("Approve this asset before publishing it.");
      return;
    }

    const previous = assets;
    setError("");
    setPendingIds((ids) => new Set(ids).add(asset.id));
    setAssets((current) =>
      current.map((item) => (item.id === asset.id ? { ...item, ...patch } : item)),
    );

    try {
      await apiRequest(`/media/${asset.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(patch),
      });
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
      await navigator.clipboard.writeText(asset.fileUrl);
      setCopiedId(asset.id);
      window.setTimeout(
        () => setCopiedId((id) => (id === asset.id ? null : id)),
        1800,
      );
    } catch {
      setError("Unable to copy the link. Copy it manually from the image URL.");
    }
  }

  function resetFilters() {
    setQuery("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setVisibilityFilter("all");
  }

  const selectClass =
    "rounded-xl border border-[#dfe8e1] bg-white px-3.5 py-2.5 text-sm text-[#17251d] outline-none transition hover:border-[#bfd5c5] focus:border-[#087443] focus:ring-4 focus:ring-[#087443]/[0.08]";

  return (
    <div className="mx-auto max-w-7xl space-y-7 pb-8">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#063d29] via-[#087443] to-[#0b8a52] px-6 py-7 text-white shadow-[0_18px_45px_rgba(6,61,41,0.16)] sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[36px] border-white/[0.07]" />
        <div className="pointer-events-none absolute -bottom-32 right-1/4 h-64 w-64 rounded-full bg-white/[0.05] blur-2xl" />
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-50">
              <Images size={13} /> Content management
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Media vault</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-emerald-50/85 sm:text-base">
              A central home for fellowship images, flyers and visual resources. Every new upload starts as a private draft until it is reviewed.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void loadAssets();
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh library
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}
      {message && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3.5 text-sm text-green-800">
          <span>{message}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setMessage("")}>
            <X size={17} />
          </button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total assets", value: stats.total, detail: "In your media library" },
          { label: "Published", value: stats.published, detail: "Visible to your audience" },
          { label: "Awaiting review", value: stats.pending, detail: "Pending visibility" },
          { label: "Drafts", value: stats.drafts, detail: "Not yet approved" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-[#e5eee7] bg-white p-4 shadow-[0_3px_14px_rgba(20,60,35,0.035)] sm:p-5">
            <p className="text-xs font-semibold text-[#698073]">{stat.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#063d29]">{stat.value}</p>
            <p className="mt-1 text-[11px] text-gray-500">{stat.detail}</p>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#e5eee7] bg-white shadow-[0_8px_30px_rgba(20,60,35,0.045)]">
        <div className="border-b border-[#edf2ee] px-5 py-5 sm:px-7">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443]">
              <Upload size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#17251d]">Add to media vault</h2>
              <p className="mt-1 text-sm text-gray-500">Upload an image directly to Cloudinary. Its secure URL will be saved with the media record.</p>
            </div>
          </div>
        </div>

        <form onSubmit={(event) => void uploadAsset(event)} className="grid gap-5 p-5 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
            <label className="text-xs font-semibold text-[#52665a]">
              Media title
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                minLength={2}
                maxLength={200}
                placeholder="e.g. Sunday service highlights"
                className="mt-2 w-full rounded-xl border border-[#dfe8e1] bg-white px-4 py-3 text-sm font-normal text-[#17251d] outline-none transition placeholder:text-gray-400 hover:border-[#bfd5c5] focus:border-[#087443] focus:ring-4 focus:ring-[#087443]/[0.08]"
              />
            </label>
            <label className="text-xs font-semibold text-[#52665a]">
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)} className={`${selectClass} mt-2 w-full font-normal`}>
                <option value="image">Image</option>
                <option value="flyer">Flyer</option>
                <option value="logo">Logo</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition sm:py-10 ${
              dragging ? "border-[#087443] bg-[#edf6f0]" : "border-[#cbdacf] bg-[#fbfdfb] hover:border-[#087443] hover:bg-[#f5faf6]"
            } ${uploading ? "cursor-wait opacity-80" : ""}`}
          >
            {previewUrl ? (
              <img src={previewUrl} alt="Selected image preview" className="mb-4 h-36 max-w-full rounded-xl object-contain shadow-sm" />
            ) : (
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443] transition group-hover:scale-105">
                <ImagePlus size={25} />
              </div>
            )}
            <p className="text-sm font-semibold text-[#203c2b]">
              {file ? file.name : "Drop your image here, or browse files"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {file ? `${formatSize(file.size)} · ${file.type}` : "JPG, PNG or WebP · Maximum 8 MB"}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_TYPES.join(",")}
              className="sr-only"
              onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              onClick={(event) => event.stopPropagation()}
              disabled={uploading}
            />
            {file && !uploading && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  clearFile();
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <X size={14} /> Remove image
              </button>
            )}
          </div>

          {uploading && (
            <div className="rounded-xl bg-[#f2f8f3] p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#345143]">
                <span className="inline-flex items-center gap-2"><LoaderCircle size={14} className="animate-spin" /> Uploading to Cloudinary</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#dce9df]">
                <div className="h-full rounded-full bg-[#087443] transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
              <button
                type="button"
                onClick={() => uploadAbortRef.current?.()}
                className="mt-3 text-xs font-semibold text-red-600 hover:underline"
              >
                Cancel upload
              </button>
            </div>
          )}

          {!cloudinaryReady && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
              Cloudinary uploads are not configured. Add <code>VITE_CLOUDINARY_CLOUD_NAME</code> and <code>VITE_CLOUDINARY_UPLOAD_PRESET</code> to your frontend environment and restart the Vite server.
            </p>
          )}

          <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#edf2ee] pt-5 sm:flex-row sm:items-center">
            <p className="text-xs leading-5 text-gray-500">New uploads are saved as private drafts. You can approve and publish them from the library.</p>
            <button
              type="submit"
              disabled={uploading || !file || !title.trim() || !cloudinaryReady}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087443] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#066239] focus:outline-none focus:ring-4 focus:ring-[#087443]/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
              {uploading ? "Uploading image…" : "Upload image"}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#e5eee7] bg-white shadow-[0_8px_30px_rgba(20,60,35,0.045)]" aria-busy={loading}>
        <div className="flex flex-col gap-4 border-b border-[#edf2ee] px-5 py-5 sm:px-7">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#17251d]">Media library</h2>
                <span className="rounded-full bg-[#edf6f0] px-2.5 py-1 text-[11px] font-bold text-[#087443]">{filtered.length}</span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {filtered.length === assets.length ? `${assets.length} assets in your library` : `Showing ${filtered.length} of ${assets.length} assets`}
              </p>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search title or category…"
                aria-label="Search media"
                className={`${selectClass} w-full pl-10`}
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#698073]"><SlidersHorizontal size={14} /> Filters</span>
            <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={selectClass}>
              <option value="all">All categories</option>
              {categories.map((item) => <option key={item} value={item}>{label(item)}</option>)}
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
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="rounded-xl px-3 py-2 text-xs font-semibold text-[#087443] transition hover:bg-[#edf6f0]">
                Clear filters
              </button>
            )}
          </div>
        </div>

        {loading && !assets.length ? (
          <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
            <LoaderCircle size={18} className="animate-spin text-[#087443]" /> Loading your media library…
          </div>
        ) : filtered.length ? (
          <>
            <div className="divide-y divide-[#edf2ee]">
              {filtered.slice(0, visibleCount).map((asset) => {
                const busy = pendingIds.has(asset.id);
                const isLive = asset.status === "approved" && asset.visibility === "published";
                return (
                  <article key={asset.id} aria-busy={busy} className={`flex flex-col gap-4 px-5 py-5 transition-colors hover:bg-[#fbfdfb] sm:flex-row sm:items-center sm:justify-between sm:px-7 ${busy ? "opacity-60" : ""}`}>
                    <div className="flex min-w-0 items-center gap-4">
                      <Thumbnail asset={asset} token={token} />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-[#17251d]">{asset.title}</h3>
                        <p className="mt-1.5 text-xs text-gray-500">
                          {label(asset.category)} <span className="px-1 text-gray-300">·</span>
                          {asset.mimeType ?? "Image"} <span className="px-1 text-gray-300">·</span>
                          {formatSize(asset.fileSize)} <span className="px-1 text-gray-300">·</span>
                          {formatDate(asset.createdAt)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusStyles[asset.status]}`}>{label(asset.status)}</span>
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${visibilityStyles[asset.visibility]}`}>{label(asset.visibility)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-2.5 sm:justify-end">
                      <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        Review status
                        <select
                          disabled={isMediaTeam || busy}
                          value={asset.status}
                          onChange={(event) => void updateAsset(asset, { status: event.target.value as MediaStatus })}
                          className="mt-1.5 block rounded-xl border border-[#dfe8e1] bg-white px-3 py-2.5 text-xs font-semibold normal-case tracking-normal text-[#17251d] outline-none focus:border-[#087443] disabled:bg-gray-100"
                        >
                          <option value="draft">Draft</option>
                          <option value="approved">Approved</option>
                          <option value="archived">Archived</option>
                        </select>
                      </label>
                      <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        Visibility
                        <select
                          disabled={!canPublish || busy}
                          value={asset.visibility}
                          onChange={(event) => void updateAsset(asset, { visibility: event.target.value as MediaVisibility })}
                          className="mt-1.5 block rounded-xl border border-[#dfe8e1] bg-white px-3 py-2.5 text-xs font-semibold normal-case tracking-normal text-[#17251d] outline-none focus:border-[#087443] disabled:bg-gray-100"
                        >
                          <option value="private">Private</option>
                          <option value="pending">Pending</option>
                          <option value="published">Published</option>
                          <option value="archived">Archived</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={!isLive}
                        title={isLive ? "Copy public image URL" : "Approve and publish this asset before sharing it."}
                        onClick={() => void copyUrl(asset)}
                        aria-label={`Copy public link for ${asset.title}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-[#dfe8e1] bg-white px-3 py-2.5 text-xs font-semibold text-[#345143] transition hover:border-[#bfd5c5] hover:bg-[#f4f9f5] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {copiedId === asset.id ? <Check size={14} className="text-[#087443]" /> : <Copy size={14} />}
                        {copiedId === asset.id ? "Copied" : "Copy link"}
                      </button>
                      {isLive && (
                        <a
                          href={asset.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${asset.title}`}
                          className="inline-flex items-center justify-center rounded-xl border border-[#dfe8e1] p-2.5 text-[#345143] transition hover:bg-[#f4f9f5]"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {filtered.length > visibleCount && (
              <div className="border-t border-[#edf2ee] p-5 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="rounded-xl border border-[#dfe8e1] bg-white px-5 py-2.5 text-sm font-semibold text-[#345143] transition hover:border-[#bfd5c5] hover:bg-[#f4f9f5]"
                >
                  Show more ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443]">
              <Images size={24} />
            </div>
            <h3 className="mt-4 text-sm font-bold text-[#203c2b]">{hasFilters ? "No matching media" : "Your media vault is empty"}</h3>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-gray-500">
              {hasFilters ? "Try adjusting your search or filters to find what you are looking for." : "Upload your first image above. It will appear here as a private draft."}
            </p>
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="mt-4 rounded-xl px-4 py-2 text-xs font-bold text-[#087443] hover:bg-[#edf6f0]">
                Clear all filters
              </button>
            )}
          </div>
        )}
      </section>

      <footer className="flex flex-col gap-2 px-1 text-xs text-gray-400 sm:flex-row sm:items-center sm:justify-between">
        <span>Media vault · {assets.length} stored {assets.length === 1 ? "asset" : "assets"}</span>
        <span>Images are hosted on Cloudinary; review and visibility are managed here.</span>
      </footer>
    </div>
  );
}
