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
  AlertTriangle,
  Check,
  ChevronDown,
  Crown,
  Download,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type Executive = {
  id: number;
  administrationId: number;
  name: string;
  position: string;
  administration: string;
  status: "Current" | "Former";
  photo: string;
  email: string;
};

type Administration = { id: number; name: string };
type ExecutiveRecord = {
  id: number;
  administrationId: number;
  fullName: string;
  position: string;
  email: string | null;
  photoUrl: string | null;
  status: "active" | "inactive";
  administrationName: string;
};
type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

type FormState = {
  name: string;
  position: string;
  customPosition: string;
  administrationId: number;
  status: Executive["status"];
  email: string;
  photo: string;
};

type FormErrors = Partial<Record<"name" | "position" | "administrationId", string>>;
type StatusFilter = "All" | Executive["status"];
type SortKey = "position" | "name" | "administration";

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

/** Listed in order of seniority; also used to sort the directory. */
const positions = [
  "President",
  "Vice President",
  "General Secretary",
  "Assistant General Secretary",
  "Financial Secretary",
  "Treasurer",
  "Public Relations Officer",
  "Welfare Secretary",
  "Prayer Secretary",
  "Choir Coordinator",
  "Media Coordinator",
  "Evangelism Coordinator",
  "Other",
];

const emptyForm: FormState = {
  name: "",
  position: "President",
  customPosition: "",
  administrationId: 0,
  status: "Current",
  email: "",
  photo: "",
};

const inputClass =
  "w-full rounded-xl border border-[#dfe8e1] bg-white px-4 py-3 text-sm text-[#17251d] outline-none transition placeholder:text-gray-400 hover:border-[#bfd5c5] focus:border-[#087443] focus:ring-4 focus:ring-[#087443]/[0.08]";

/* -------------------------------------------------------------------------- */
/*  Cloudinary                                                                 */
/*                                                                             */
/*  Add to .env (then restart Vite):                                           */
/*    VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name                               */
/*    VITE_CLOUDINARY_UPLOAD_PRESET=your-unsigned-preset                       */
/*    VITE_CLOUDINARY_FOLDER=                         (optional, usually blank) */
/* -------------------------------------------------------------------------- */

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
// Optional. Leave unset to let the upload preset's own folder setting decide.
const UPLOAD_FOLDER = (import.meta.env.VITE_CLOUDINARY_FOLDER as string | undefined) ?? "";

const cloudinaryReady = Boolean(CLOUD_NAME && UPLOAD_PRESET);
const MAX_UPLOAD_MB = 5;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Inserts a crop/format/quality transformation into a Cloudinary delivery URL. */
function optimize(url: string, width: number, height: number) {
  if (!url.includes("res.cloudinary.com")) return url;
  const transformation = `c_fill,g_auto,w_${width},h_${height},f_auto,q_auto`;
  // Only when the URL has no transformation yet (the segment after /upload/ is the version).
  return url.replace(/\/upload\/(v\d+\/)/, `/upload/${transformation}/$1`);
}

function uploadToCloudinary(file: File, onProgress: (percent: number) => void) {
  const request = new XMLHttpRequest();

  const promise = new Promise<string>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", UPLOAD_PRESET as string);
    if (UPLOAD_FOLDER) body.append("folder", UPLOAD_FOLDER);

    request.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };

    request.onload = () => {
      try {
        const response = JSON.parse(request.responseText);
        if (request.status >= 200 && request.status < 300 && response.secure_url) {
          resolve(response.secure_url as string);
        } else {
          reject(new Error(response?.error?.message ?? "Upload failed. Please try again."));
        }
      } catch {
        reject(new Error("Upload failed. Please try again."));
      }
    };
    request.onerror = () => reject(new Error("Network error while uploading. Check your connection."));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));

    request.send(body);
  });

  return { promise, abort: () => request.abort() };
}

/* -------------------------------------------------------------------------- */
/*  Small pieces                                                               */
/* -------------------------------------------------------------------------- */

function Avatar({ src, name, size = 56 }: { src: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    return (
      <img
        src={optimize(src, size * 2, size * 2)}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-2xl object-cover object-top"
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443]"
    >
      <UserRound size={size * 0.45} />
    </div>
  );
}

function Toast({
  toast,
  onClose,
}: {
  toast: { kind: "success" | "error"; text: string } | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onClose, toast.kind === "error" ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      className={`fixed bottom-5 right-5 z-[200] flex max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ${
        toast.kind === "error" ? "bg-red-600 text-white" : "bg-[#063d29] text-white"
      }`}
    >
      {toast.kind === "error" ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <Check size={18} className="mt-0.5 shrink-0 text-[#F7D94A]" />}
      <span>{toast.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
        <X size={15} />
      </button>
    </div>
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <h3 className="font-semibold text-[#17251d]">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-gray-500">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#e5eae6] px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? "bg-red-600 hover:bg-red-700" : "bg-[#087443] hover:bg-[#063d29]"
            }`}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Photo uploader (direct to Cloudinary)                                      */
/* -------------------------------------------------------------------------- */

function PhotoUploader({
  value,
  name,
  onChange,
  onBusyChange,
}: {
  value: string;
  name: string;
  onChange: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<(() => void) | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  // Cancel an in-flight upload if the form closes.
  useEffect(() => () => abortRef.current?.(), []);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Please choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`That image is larger than ${MAX_UPLOAD_MB} MB. Please choose a smaller one.`);
      return;
    }

    const upload = uploadToCloudinary(file, setProgress);
    abortRef.current = upload.abort;
    setProgress(0);
    onBusyChange(true);

    try {
      onChange(await upload.promise);
    } catch (uploadError) {
      if (!(uploadError instanceof DOMException && uploadError.name === "AbortError")) {
        setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
      onBusyChange(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  }

  const uploading = progress !== null;

  /* Cloudinary not configured: fall back to a pasted URL instead of a dead form. */
  if (!cloudinaryReady) {
    return (
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Profile photo URL</label>
        <input
          type="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://…"
          className={inputClass}
        />
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          Direct uploads are off. Add <code>VITE_CLOUDINARY_CLOUD_NAME</code> and{" "}
          <code>VITE_CLOUDINARY_UPLOAD_PRESET</code> to your <code>.env</code> and restart the dev server.
        </p>
      </div>
    );
  }

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">Profile photo</label>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex items-center gap-4 rounded-2xl border border-dashed p-4 transition ${
          dragging ? "border-[#087443] bg-[#eaf5ee]" : "border-[#cfdcd2] bg-[#fafcfa]"
        }`}
      >
        {value ? (
          <Avatar src={value} name={name || "Executive"} size={72} />
        ) : (
          <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl bg-[#edf6f0] text-[#087443]">
            <ImagePlus size={26} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          {uploading ? (
            <>
              <p className="text-sm font-medium text-[#17251d]">Uploading… {progress}%</p>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e3ece5]"
                role="progressbar"
                aria-valuenow={progress ?? 0}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-[#087443] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => abortRef.current?.()}
                className="mt-2 text-xs font-semibold text-gray-500 hover:text-red-600"
              >
                Cancel upload
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#17251d]">
                {value ? "Photo uploaded" : "Drag a photo here, or choose one"}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                JPG, PNG or WebP, up to {MAX_UPLOAD_MB} MB. A portrait works best.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="rounded-lg border border-[#d5e3d8] px-3 py-1.5 text-xs font-semibold text-[#087443] hover:bg-[#eaf5ee]"
                >
                  {value ? "Replace photo" : "Choose photo"}
                </button>
                {value && (
                  <button
                    type="button"
                    onClick={() => onChange("")}
                    className="rounded-lg border border-[#e5eae6] px-3 py-1.5 text-xs font-semibold text-gray-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    Remove
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          className="sr-only"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function ExecutivesPage() {
  const { token, user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";

  const [executives, setExecutives] = useState<Executive[]>([]);
  const [administrationRecords, setAdministrationRecords] = useState<Administration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [administrationFilter, setAdministrationFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("position");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const initialForm = useRef<string>("");
  const nameRef = useRef<HTMLInputElement>(null);

  const [confirm, setConfirm] = useState<
    | { kind: "deactivate"; executive: Executive }
    | { kind: "discard" }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const closeToast = useCallback(() => setToast(null), []);

  const loadExecutives = useCallback(async () => {
    setLoadError("");
    try {
      const [executiveResponse, administrationResponse] = await Promise.all([
        apiRequest<ApiEnvelope<ExecutiveRecord[]>>("/executives/admin/all", { token }),
        apiRequest<ApiEnvelope<Administration[]>>("/administrations", { token }),
      ]);
      setExecutives(
        executiveResponse.data.map((record) => ({
          id: record.id,
          administrationId: record.administrationId,
          name: record.fullName,
          position: record.position,
          administration: record.administrationName,
          status: record.status === "active" ? "Current" : "Former",
          photo: record.photoUrl ?? "",
          email: record.email ?? "",
        })),
      );
      setAdministrationRecords(administrationResponse.data.map(({ id, name }) => ({ id, name })));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load executives.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadExecutives();
  }, [loadExecutives]);

  /* ----------------------------- derived data ----------------------------- */

  const currentCount = executives.filter((e) => e.status === "Current").length;
  const formerCount = executives.length - currentCount;
  const missingPhotoCount = executives.filter((e) => !e.photo).length;

  const filteredExecutives = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rank = (position: string) => {
      const index = positions.indexOf(position);
      return index === -1 ? positions.length : index;
    };

    return executives
      .filter((executive) => {
        const matchesSearch =
          !term ||
          executive.name.toLowerCase().includes(term) ||
          executive.position.toLowerCase().includes(term) ||
          executive.administration.toLowerCase().includes(term) ||
          executive.email.toLowerCase().includes(term);
        const matchesStatus = statusFilter === "All" || executive.status === statusFilter;
        const matchesAdministration =
          administrationFilter === "all" ||
          executive.administrationId === Number(administrationFilter);
        return matchesSearch && matchesStatus && matchesAdministration;
      })
      .sort((a, b) => {
        if (sortKey === "name") return a.name.localeCompare(b.name);
        if (sortKey === "administration") {
          return (
            a.administration.localeCompare(b.administration) ||
            rank(a.position) - rank(b.position)
          );
        }
        return rank(a.position) - rank(b.position) || a.name.localeCompare(b.name);
      });
  }, [executives, search, statusFilter, administrationFilter, sortKey]);

  const filtersActive =
    search.trim() !== "" || statusFilter !== "All" || administrationFilter !== "all";

  function clearFilters() {
    setSearch("");
    setStatusFilter("All");
    setAdministrationFilter("all");
  }

  /* ------------------------------ form helpers ----------------------------- */

  const isDirty = modalOpen && JSON.stringify(form) !== initialForm.current;

  function openModal(next: FormState, id: number | null) {
    setEditingId(id);
    setForm(next);
    setErrors({});
    initialForm.current = JSON.stringify(next);
    setModalOpen(true);
  }

  function openAddModal() {
    openModal({ ...emptyForm, administrationId: administrationRecords[0]?.id ?? 0 }, null);
  }

  function openEditModal(executive: Executive) {
    const known = positions.includes(executive.position);
    openModal(
      {
        name: executive.name === "Name to be added" ? "" : executive.name,
        position: known ? executive.position : "Other",
        customPosition: known ? "" : executive.position,
        administrationId: executive.administrationId,
        status: executive.status,
        email: executive.email,
        photo: executive.photo,
      },
      executive.id,
    );
  }

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setErrors({});
    setConfirm(null);
  }, []);

  function requestClose() {
    if (saving) return;
    if (isDirty) setConfirm({ kind: "discard" });
    else closeModal();
  }

  useEffect(() => {
    if (!modalOpen) return;
    nameRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [modalOpen]);

  useEffect(() => {
    if (!modalOpen || confirm) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, confirm, isDirty, saving]);

  function resolvedPosition(state: FormState) {
    return state.position === "Other" ? state.customPosition.trim() : state.position;
  }

  function validate(state: FormState) {
    const next: FormErrors = {};
    if (state.name.trim().length < 2) next.name = "Enter the executive's full name.";
    if (!state.administrationId) next.administrationId = "Select an administration.";
    if (!resolvedPosition(state)) next.position = "Enter the position title.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function buildPayload(state: FormState) {
    return {
      administrationId: state.administrationId,
      fullName: state.name.trim(),
      position: resolvedPosition(state),
      email: state.email.trim() || null,
      photoUrl: state.photo.trim() || null,
      status: state.status === "Current" ? "active" : "inactive",
    };
  }

  /* -------------------------------- actions -------------------------------- */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (photoBusy) return;
    if (!validate(form)) return;

    setSaving(true);
    try {
      await apiRequest(editingId !== null ? `/executives/${editingId}` : "/executives", {
        method: editingId !== null ? "PATCH" : "POST",
        token,
        body: JSON.stringify(buildPayload(form)),
      });
      await loadExecutives();
      setToast({
        kind: "success",
        text: editingId !== null ? "Executive updated." : "Executive added.",
      });
      closeModal();
    } catch (error) {
      setToast({
        kind: "error",
        text: error instanceof Error ? error.message : "Unable to save executive.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(executive: Executive) {
    const nextStatus: Executive["status"] = executive.status === "Current" ? "Former" : "Current";
    try {
      await apiRequest(`/executives/${executive.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(
          buildPayload({
            name: executive.name,
            position: positions.includes(executive.position) ? executive.position : "Other",
            customPosition: positions.includes(executive.position) ? "" : executive.position,
            administrationId: executive.administrationId,
            status: nextStatus,
            email: executive.email,
            photo: executive.photo,
          }),
        ),
      });
      await loadExecutives();
      setToast({ kind: "success", text: `${executive.name} marked as ${nextStatus.toLowerCase()}.` });
    } catch (error) {
      setToast({
        kind: "error",
        text: error instanceof Error ? error.message : "Unable to update status.",
      });
    }
  }

  async function confirmDeactivate(executive: Executive) {
    setConfirmBusy(true);
    try {
      await apiRequest(`/executives/${executive.id}`, { method: "DELETE", token });
      await loadExecutives();
      setToast({ kind: "success", text: `${executive.name} deactivated.` });
      setConfirm(null);
    } catch (error) {
      setToast({
        kind: "error",
        text: error instanceof Error ? error.message : "Unable to deactivate executive.",
      });
      setConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  function exportCsv() {
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = [
      ["Name", "Position", "Administration", "Status", "Email", "Photo URL"],
      ...filteredExecutives.map((e) => [e.name, e.position, e.administration, e.status, e.email, e.photo]),
    ];
    const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `jccf-executives-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  /* --------------------------------- render -------------------------------- */

  const summary: { label: string; value: number; icon: typeof Users; filter: StatusFilter }[] = [
    { label: "Total executives", value: executives.length, icon: Users, filter: "All" },
    { label: "Current executives", value: currentCount, icon: Crown, filter: "Current" },
    { label: "Former executives", value: formerCount, icon: UserRound, filter: "Former" },
  ];

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <section className="relative overflow-hidden rounded-3xl border border-[#dcebe0] bg-gradient-to-br from-white via-[#f7fbf8] to-[#eaf5ee] p-5 shadow-sm sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full border-[28px] border-[#087443]/[0.045]" />
        <div className="pointer-events-none absolute -bottom-24 right-28 h-48 w-48 rounded-full bg-[#087443]/[0.04] blur-2xl" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-[#087443]">
            Content management
          </p>
          <h1 className="text-2xl font-bold text-[#17251d] sm:text-3xl">Executive management</h1>
          <p className="mt-1.5 text-sm text-gray-500">
            Manage fellowship leaders, their positions and administration records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredExecutives.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e5eae6] bg-white px-4 py-3 text-sm font-semibold text-gray-600 transition hover:border-[#087443] hover:text-[#087443] disabled:opacity-50"
          >
            <Download size={16} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            disabled={administrationRecords.length === 0}
            title={administrationRecords.length === 0 ? "Create an administration first" : undefined}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087443] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#063d29] disabled:opacity-60"
          >
            <Plus size={18} />
            Add executive
          </button>
        </div>
        </div>
      </section>

      {/* Summary (click to filter) */}
      <section className="grid gap-3 sm:grid-cols-3">
        {summary.map((item) => {
          const Icon = item.icon;
          const active = statusFilter === item.filter;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setStatusFilter(item.filter)}
              aria-pressed={active}
              className={`group rounded-2xl border bg-white p-5 text-left shadow-[0_2px_12px_rgba(20,60,35,0.025)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                active ? "border-[#087443] ring-1 ring-[#087443]/10 shadow-sm" : "border-[#e8eee9] hover:border-[#b8d6c2]"
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">{item.label}</p>
                <span className="rounded-xl bg-[#edf6f0] p-2.5 text-[#087443] transition group-hover:bg-[#087443] group-hover:text-white">
                  <Icon size={19} />
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <p className="text-3xl font-bold tracking-tight text-[#17251d]">{loading ? "–" : item.value}</p>
                <span className={`text-[11px] font-semibold ${active ? "text-[#087443]" : "text-gray-400"}`}>
                  {active ? "Viewing" : "View"}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {!loading && missingPhotoCount > 0 && executives.length > 0 && (
        <p className="rounded-xl bg-[#fffbeb] px-4 py-3 text-xs text-amber-800">
          {missingPhotoCount} {missingPhotoCount === 1 ? "executive has" : "executives have"} no
          photo yet, so the public leadership page shows initials for them.
        </p>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadExecutives();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 font-semibold underline underline-offset-4"
          >
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      )}

      {/* Directory */}
      <section className="overflow-hidden rounded-3xl border border-[#e5ece7] bg-white shadow-[0_8px_30px_rgba(20,60,35,0.035)]">
        <div className="border-b border-[#edf2ee] bg-[#fcfdfc] p-5 sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#087443]" />
                <h2 className="font-semibold tracking-tight text-[#17251d]">Executive directory</h2>
              </div>
              <p className="mt-1 text-xs text-gray-500">Browse, search and manage fellowship leadership profiles.</p>
            </div>
            <p className="text-xs font-medium text-[#087443]">{filteredExecutives.length} displayed</p>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, role, email or administration"
                aria-label="Search executives"
                className={`${inputClass} py-2.5 pl-10 pr-10`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 transition hover:bg-[#edf6f0] hover:text-[#087443]"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <SelectBox
              label="Filter by administration"
              value={administrationFilter}
              onChange={setAdministrationFilter}
              className="lg:w-52"
            >
              <option value="all">All administrations</option>
              {administrationRecords.map((administration) => (
                <option key={administration.id} value={administration.id}>
                  {administration.name}
                </option>
              ))}
            </SelectBox>

            <SelectBox
              label="Sort executives"
              value={sortKey}
              onChange={(value) => setSortKey(value as SortKey)}
              className="lg:w-44"
            >
              <option value="position">Sort: Position</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="administration">Sort: Administration</option>
            </SelectBox>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3" aria-hidden="true">
            {[0, 1, 2].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-2xl bg-[#f0f5f1]" />
            ))}
          </div>
        ) : filteredExecutives.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Users size={35} className="mx-auto text-gray-300" />
            <h3 className="mt-4 font-semibold text-[#17251d]">
              {executives.length ? "No executives match these filters" : "No executives yet"}
            </h3>
            <p className="mt-2 text-sm text-gray-500">
              {executives.length
                ? "Try another search or clear the filters."
                : "Add the first executive to get started."}
            </p>
            {filtersActive && executives.length > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 rounded-xl border border-[#d5e3d8] px-5 py-2.5 text-sm font-semibold text-[#087443] hover:bg-[#eaf5ee]"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {filteredExecutives.map((executive) => (
              <article
                key={executive.id}
                className="group flex flex-col rounded-2xl border border-[#e8eee9] bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#a9cdb4] hover:shadow-[0_12px_28px_rgba(8,116,67,0.08)] sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar src={executive.photo} name={executive.name} />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[#17251d]">
                        {executive.name}
                      </h3>
                      <p className="mt-1 truncate text-xs text-[#087443]">{executive.position}</p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      executive.status === "Current"
                        ? "bg-[#eaf5ee] text-[#087443]"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {executive.status}
                  </span>
                </div>

                <div className="mt-4 flex-1 border-t border-[#edf0ed] pt-3">
                  <p className="text-[11px] text-gray-400">Administration</p>
                  <p className="mt-0.5 text-xs font-medium text-gray-600">{executive.administration}</p>
                  {executive.email && (
                    <a
                      href={`mailto:${executive.email}`}
                      className="mt-2 block truncate text-xs text-gray-400 hover:text-[#087443]"
                    >
                      {executive.email}
                    </a>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(executive)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#e5eae6] py-2.5 text-xs font-semibold text-gray-600 transition hover:border-[#087443] hover:text-[#087443]"
                  >
                    <Pencil size={14} />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleStatus(executive)}
                    className="rounded-lg border border-[#e5eae6] px-3 text-xs font-semibold text-gray-500 transition hover:border-[#087443] hover:text-[#087443]"
                  >
                    {executive.status === "Current" ? "Mark former" : "Mark current"}
                  </button>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirm({ kind: "deactivate", executive })}
                      aria-label={`Deactivate ${executive.name}`}
                      title="Deactivate executive"
                      className="rounded-lg border border-[#e5eae6] px-3 text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-[#edf0ed] bg-[#fcfdfc] px-5 py-4 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
          <span>Showing <strong className="font-semibold text-[#17251d]">{filteredExecutives.length}</strong> of <strong className="font-semibold text-[#17251d]">{executives.length}</strong> executives</span>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="w-fit font-semibold text-[#087443] transition hover:text-[#063d29]">
              Clear all filters
            </button>
          )}
        </div>
      </section>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) requestClose();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "Edit executive" : "Add new executive"}
            className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#edf0ed] px-5 py-5 sm:px-7">
              <div>
                <h2 className="font-semibold text-[#17251d]">
                  {editingId ? "Edit executive" : "Add new executive"}
                </h2>
                <p className="mt-1 text-xs text-gray-400">Enter the executive's information below.</p>
              </div>

              <button
                type="button"
                onClick={requestClose}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-5 p-5 sm:p-7">
              <PhotoUploader
                value={form.photo}
                name={form.name}
                onChange={(photo) => setForm((current) => ({ ...current, photo }))}
                onBusyChange={setPhotoBusy}
              />

              <div>
                <label htmlFor="exec-name" className="mb-2 block text-sm font-medium text-gray-700">
                  Full name *
                </label>
                <input
                  id="exec-name"
                  ref={nameRef}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Enter full name"
                  aria-invalid={Boolean(errors.name)}
                  className={`${inputClass} ${errors.name ? "border-red-300" : ""}`}
                />
                {errors.name && <p className="mt-1.5 text-xs text-red-600">{errors.name}</p>}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="exec-position" className="mb-2 block text-sm font-medium text-gray-700">
                    Executive position *
                  </label>
                  <select
                    id="exec-position"
                    value={form.position}
                    onChange={(event) => setForm({ ...form, position: event.target.value })}
                    className={inputClass}
                  >
                    {positions.map((position) => (
                      <option key={position} value={position}>
                        {position}
                      </option>
                    ))}
                  </select>
                  {form.position === "Other" && (
                    <>
                      <input
                        value={form.customPosition}
                        onChange={(event) => setForm({ ...form, customPosition: event.target.value })}
                        placeholder="Type the position title"
                        aria-label="Custom position title"
                        aria-invalid={Boolean(errors.position)}
                        className={`${inputClass} mt-2 ${errors.position ? "border-red-300" : ""}`}
                      />
                      {errors.position && (
                        <p className="mt-1.5 text-xs text-red-600">{errors.position}</p>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <label htmlFor="exec-admin" className="mb-2 block text-sm font-medium text-gray-700">
                    Administration *
                  </label>
                  <select
                    id="exec-admin"
                    value={form.administrationId}
                    onChange={(event) =>
                      setForm({ ...form, administrationId: Number(event.target.value) })
                    }
                    aria-invalid={Boolean(errors.administrationId)}
                    className={`${inputClass} ${errors.administrationId ? "border-red-300" : ""}`}
                  >
                    <option value={0} disabled>
                      Select an administration
                    </option>
                    {administrationRecords.map((administration) => (
                      <option key={administration.id} value={administration.id}>
                        {administration.name}
                      </option>
                    ))}
                  </select>
                  {errors.administrationId && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.administrationId}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="exec-email" className="mb-2 block text-sm font-medium text-gray-700">
                    Email address
                  </label>
                  <input
                    id="exec-email"
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                    placeholder="Optional"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="exec-status" className="mb-2 block text-sm font-medium text-gray-700">
                    Executive status
                  </label>
                  <select
                    id="exec-status"
                    value={form.status}
                    onChange={(event) =>
                      setForm({ ...form, status: event.target.value as Executive["status"] })
                    }
                    className={inputClass}
                  >
                    <option value="Current">Current executive</option>
                    <option value="Former">Former executive</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-[#edf0ed] pt-5 sm:flex-row sm:items-center sm:justify-end">
                {photoBusy && (
                  <p className="text-xs text-gray-400 sm:mr-auto">Wait for the photo to finish uploading.</p>
                )}
                <button
                  type="button"
                  onClick={requestClose}
                  className="rounded-xl border border-[#e5eae6] px-5 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || photoBusy || administrationRecords.length === 0}
                  className="rounded-xl bg-[#087443] px-6 py-3 text-sm font-semibold text-white hover:bg-[#063d29] disabled:opacity-60"
                >
                  {saving ? "Saving…" : editingId ? "Save changes" : "Add executive"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmations */}
      {confirm?.kind === "deactivate" && (
        <ConfirmDialog
          title={`Deactivate ${confirm.executive.name}?`}
          message="They will no longer appear on the public leadership page. You can bring them back later with Mark current."
          confirmLabel="Deactivate"
          danger
          busy={confirmBusy}
          onConfirm={() => void confirmDeactivate(confirm.executive)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "discard" && (
        <ConfirmDialog
          title="Discard your changes?"
          message="You have unsaved changes (including any uploaded photo). Closing now will discard them."
          confirmLabel="Discard"
          danger
          onConfirm={closeModal}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function SelectBox({
  label,
  value,
  onChange,
  className = "",
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="w-full appearance-none rounded-xl border border-[#e5eae6] bg-white px-4 py-2.5 pr-10 text-sm outline-none focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/15"
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
      />
    </div>
  );
}