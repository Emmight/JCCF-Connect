import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  Copy,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useLocation } from "react-router-dom";

import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import ImageUpload from "../components/ImageUpload";
import { optimizeImage } from "../lib/cloudinary";
import {
  BulkBar,
  ConfirmDialog,
  Field,
  FilterChips,
  Modal,
  Pagination,
  Toast,
  downloadCsv,
  inputClass,
  useToast,
} from "./AdminUi";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type Administration = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  status: "upcoming" | "current" | "past";
  isFeatured: boolean;
};

type Programme = {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  category: string;
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
  imageUrl: string | null;
  registrationUrl: string | null;
  status: "draft" | "published" | "cancelled" | "completed";
  isFeatured: boolean;
};

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };
type Token = ReturnType<typeof useAuth>["token"];

/* -------------------------------------------------------------------------- */
/*  Constants & helpers                                                        */
/* -------------------------------------------------------------------------- */

const PAGE_SIZE = 10;

const categories = [
  "worship",
  "prayer",
  "bible_study",
  "conference",
  "seminar",
  "outreach",
  "fellowship",
  "other",
];
const programmeStatuses: Programme["status"][] = ["draft", "published", "cancelled", "completed"];
const administrationStatuses: Administration["status"][] = ["upcoming", "current", "past"];

const statusStyle: Record<string, string> = {
  published: "border-[#cfe5d6] bg-[#eaf5ee] text-[#087443]",
  current: "border-[#cfe5d6] bg-[#eaf5ee] text-[#087443]",
  draft: "border-gray-200 bg-gray-100 text-gray-600",
  upcoming: "border-[#f3e6b0] bg-[#fff8db] text-[#9a7410]",
  completed: "border-[#f3e6b0] bg-[#fff8db] text-[#9a7410]",
  past: "border-gray-200 bg-gray-100 text-gray-600",
  cancelled: "border-[#f6d3cb] bg-[#fff0ec] text-[#e44732]",
};

function label(value: string) {
  return value.replace(/_/g, " ");
}

function todayKey() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const dateOnly = (value: string | null | undefined) => (value ? value.slice(0, 10) : "");

function formatDate(value: string | null | undefined) {
  const key = dateOnly(value);
  if (!key) return "";
  const date = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return key;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatTime(value: string | null | undefined) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  if (Number.isNaN(hours)) return value;
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${hours % 12 || 12}:${String(minutes ?? 0).padStart(2, "0")} ${suffix}`;
}

function daysBetween(fromKey: string, toKey: string) {
  const from = new Date(`${fromKey}T00:00:00Z`).getTime();
  const to = new Date(`${toKey}T00:00:00Z`).getTime();
  return Math.round((to - from) / 86400000);
}

function relativeLabel(start: string, end: string | null, today: string) {
  const diff = daysBetween(today, start);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1) return `In ${diff} days`;
  if (end && end >= today) return "Ongoing";
  return `${Math.abs(diff)} ${Math.abs(diff) === 1 ? "day" : "days"} ago`;
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function useCatalog<T>(endpoint: string, token: Token) {
  const [records, setRecords] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setError("");
    try {
      const response = await apiRequest<ApiEnvelope<T[]>>(`${endpoint}/admin/all`, { token });
      setRecords(response.data ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }, [endpoint, token]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  return { records, loading, error, reload };
}

/* -------------------------------------------------------------------------- */
/*  Small shared pieces                                                        */
/* -------------------------------------------------------------------------- */

function PageHeader({
  title,
  description,
  addLabel,
  onAdd,
  onExport,
  exportDisabled,
}: {
  title: string;
  description: string;
  addLabel: string;
  onAdd: () => void;
  onExport: () => void;
  exportDisabled: boolean;
}) {
  return (
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="mb-1.5 text-xs font-semibold tracking-wide text-[#087443]">Content management</p>
        <h1 className="text-2xl font-bold text-[#17251d] sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-sm text-gray-500">{description}</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onExport}
          disabled={exportDisabled}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e5eae6] bg-white px-4 py-3 text-sm font-semibold text-gray-600 transition hover:border-[#087443] hover:text-[#087443] disabled:opacity-50"
        >
          <Download size={16} />
          Export CSV
        </button>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#087443] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#063d29]"
        >
          <Plus size={17} />
          {addLabel}
        </button>
      </div>
    </header>
  );
}

function StatTiles({ items }: { items: { label: string; value: number; onClick: () => void }[] }) {
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.onClick}
          className="rounded-2xl border border-[#e8eee9] bg-white p-4 text-left transition hover:border-[#b8d6c2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
        >
          <p className="text-xs text-gray-500">{item.label}</p>
          <p className="mt-2 text-2xl font-bold text-[#17251d]">{item.value}</p>
        </button>
      ))}
    </section>
  );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex shrink-0 items-center gap-1.5 font-semibold underline underline-offset-4"
      >
        <RefreshCw size={14} /> Try again
      </button>
    </div>
  );
}

function Toolbar({
  query,
  onQuery,
  placeholder,
  children,
}: {
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`${inputClass} py-2.5 pl-10`}
        />
      </div>
      {children}
    </div>
  );
}

function SmallSelect({
  value,
  onChange,
  ariaLabel,
  className = "",
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
      className={`rounded-xl border border-[#e5eae6] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/15 ${className}`}
    >
      {children}
    </select>
  );
}

function StatusSelect({
  value,
  options,
  disabled,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold capitalize outline-none focus-visible:ring-2 focus-visible:ring-[#087443] disabled:cursor-wait disabled:opacity-60 ${statusStyle[value] ?? statusStyle.draft}`}
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {label(option)}
        </option>
      ))}
    </select>
  );
}

function FeatureButton({
  featured,
  disabled,
  onClick,
  name,
}: {
  featured: boolean;
  disabled?: boolean;
  onClick: () => void;
  name: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={featured}
      aria-label={featured ? `Remove ${name} from featured` : `Feature ${name}`}
      title={featured ? "Featured" : "Feature this record"}
      className={`rounded-lg p-1.5 transition disabled:opacity-50 ${
        featured ? "text-[#d4a514]" : "text-gray-300 hover:text-[#d4a514]"
      }`}
    >
      <Star size={17} fill={featured ? "currentColor" : "none"} />
    </button>
  );
}

function Thumb({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    return (
      <img
        src={optimizeImage(src, 112, 112)}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-11 w-14 shrink-0 rounded-lg object-cover"
      />
    );
  }
  return (
    <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-[#edf6f0] text-[#087443]">
      <CalendarDays size={18} />
    </div>
  );
}

function Skeleton({ columns }: { columns: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((row) => (
        <tr key={row} aria-hidden="true">
          <td colSpan={columns} className="px-5 py-3">
            <div className="h-9 animate-pulse rounded-lg bg-[#f0f5f1]" />
          </td>
        </tr>
      ))}
    </>
  );
}

const thClass = "px-5 py-3 font-semibold";

/* ========================================================================== */
/*  Programmes                                                                 */
/* ========================================================================== */

type ProgrammeForm = {
  title: string;
  category: string;
  status: Programme["status"];
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  imageUrl: string;
  registrationUrl: string;
  description: string;
  isFeatured: boolean;
};

const emptyProgramme: ProgrammeForm = {
  title: "",
  category: "other",
  status: "draft",
  startDate: "",
  endDate: "",
  startTime: "",
  endTime: "",
  venue: "",
  imageUrl: "",
  registrationUrl: "",
  description: "",
  isFeatured: false,
};

function programmeToForm(record: Programme): ProgrammeForm {
  return {
    title: record.title,
    category: record.category || "other",
    status: record.status,
    startDate: dateOnly(record.startDate),
    endDate: dateOnly(record.endDate),
    startTime: (record.startTime ?? "").slice(0, 5),
    endTime: (record.endTime ?? "").slice(0, 5),
    venue: record.venue ?? "",
    imageUrl: record.imageUrl ?? "",
    registrationUrl: record.registrationUrl ?? "",
    description: record.description ?? "",
    isFeatured: record.isFeatured,
  };
}

function programmePayload(form: ProgrammeForm) {
  return {
    title: form.title.trim(),
    description: form.description.trim() || null,
    category: form.category,
    startDate: form.startDate,
    endDate: form.endDate || null,
    startTime: form.startTime || null,
    endTime: form.endTime || null,
    venue: form.venue.trim() || null,
    imageUrl: form.imageUrl.trim() || null,
    registrationUrl: form.registrationUrl.trim() || null,
    status: form.status,
    isFeatured: form.isFeatured,
  };
}

type ProgrammeErrors = Partial<Record<keyof ProgrammeForm, string>>;

function validateProgramme(form: ProgrammeForm): ProgrammeErrors {
  const errors: ProgrammeErrors = {};
  if (form.title.trim().length < 3) errors.title = "Enter a title of at least 3 characters.";
  if (!form.startDate) errors.startDate = "Choose a start date.";
  if (form.endDate && form.startDate && form.endDate < form.startDate) {
    errors.endDate = "The end date can't be before the start date.";
  }
  const sameDay = !form.endDate || form.endDate === form.startDate;
  if (sameDay && form.startTime && form.endTime && form.endTime <= form.startTime) {
    errors.endTime = "The end time must be after the start time.";
  }
  if (form.registrationUrl.trim() && !isHttpUrl(form.registrationUrl.trim())) {
    errors.registrationUrl = "Enter a full link starting with http:// or https://";
  }
  if (form.imageUrl.trim() && !isHttpUrl(form.imageUrl.trim())) {
    errors.imageUrl = "Enter a full link starting with http:// or https://";
  }
  return errors;
}

type ProgrammeSort = "date_desc" | "date_asc" | "title";

function ProgrammesManager() {
  const { token, user } = useAuth();
  const adminOnly = user?.role === "super_admin";
  const { records, loading, error, reload } = useCatalog<Programme>("/programmes", token);
  const { toast, notify, dismiss } = useToast();
  const today = todayKey();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [period, setPeriod] = useState("all");
  const [sort, setSort] = useState<ProgrammeSort>("date_desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Programme | null>(null);
  const [form, setForm] = useState<ProgrammeForm>(emptyProgramme);
  const [errors, setErrors] = useState<ProgrammeErrors>({});
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const initialForm = useRef("");

  const [confirm, setConfirm] = useState<
    { kind: "archive"; ids: number[]; name: string } | { kind: "discard" } | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* ------------------------------- derived ------------------------------- */

  const endKey = (record: Programme) => dateOnly(record.endDate) || dateOnly(record.startDate);

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { all: records.length };
    for (const status of programmeStatuses) byStatus[status] = 0;
    for (const record of records) byStatus[record.status] = (byStatus[record.status] ?? 0) + 1;
    return byStatus;
  }, [records]);

  const upcomingPublished = records.filter(
    (record) => record.status === "published" && endKey(record) >= today,
  ).length;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return records
      .filter((record) => {
        if (statusFilter !== "all" && record.status !== statusFilter) return false;
        if (period === "upcoming" && endKey(record) < today) return false;
        if (period === "past" && endKey(record) >= today) return false;
        if (!term) return true;
        return `${record.title} ${record.category} ${record.venue ?? ""} ${record.status}`
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        if (sort === "title") return a.title.localeCompare(b.title);
        const diff = dateOnly(a.startDate).localeCompare(dateOnly(b.startDate));
        return sort === "date_asc" ? diff : -diff;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, query, statusFilter, period, sort, today]);

  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtersActive = query.trim() !== "" || statusFilter !== "all" || period !== "all";

  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [query, statusFilter, period, sort]);

  // Stay on a valid page after deleting or filtering.
  useEffect(() => {
    const last = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page > last) setPage(last);
  }, [filtered.length, page]);

  const allOnPageSelected = pageRows.length > 0 && pageRows.every((row) => selected.has(row.id));

  function toggleRow(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of pageRows) {
        if (allOnPageSelected) next.delete(row.id);
        else next.add(row.id);
      }
      return next;
    });
  }

  /* ------------------------------- form ---------------------------------- */

  const isDirty = modalOpen && JSON.stringify(form) !== initialForm.current;

  function openModal(next: ProgrammeForm, record: Programme | null) {
    setEditing(record);
    setForm(next);
    setErrors({});
    initialForm.current = JSON.stringify(next);
    setModalOpen(true);
  }

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditing(null);
    setConfirm(null);
    setErrors({});
  }, []);

  function requestClose() {
    if (saving) return;
    if (isDirty) setConfirm({ kind: "discard" });
    else closeModal();
  }

  function set<K extends keyof ProgrammeForm>(key: K, value: ProgrammeForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function duplicate(record: Programme) {
    openModal(
      { ...programmeToForm(record), title: `${record.title} (copy)`, status: "draft", isFeatured: false },
      null,
    );
  }

  /* ------------------------------ actions -------------------------------- */

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (imageBusy) return;
    const found = validateProgramme(form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await apiRequest(editing ? `/programmes/${editing.id}` : "/programmes", {
        method: editing ? "PATCH" : "POST",
        token,
        body: JSON.stringify(programmePayload(form)),
      });
      await reload();
      notify("success", editing ? "Programme updated." : "Programme created.");
      closeModal();
    } catch (saveError) {
      notify("error", saveError instanceof Error ? saveError.message : "Unable to save programme.");
    } finally {
      setSaving(false);
    }
  }

  function markBusy(ids: number[], busy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (busy) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function quickUpdate(record: Programme, changes: Partial<ProgrammeForm>, success: string) {
    markBusy([record.id], true);
    try {
      await apiRequest(`/programmes/${record.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(programmePayload({ ...programmeToForm(record), ...changes })),
      });
      await reload();
      notify("success", success);
    } catch (updateError) {
      notify("error", updateError instanceof Error ? updateError.message : "Unable to update programme.");
    } finally {
      markBusy([record.id], false);
    }
  }

  async function bulkStatus(status: Programme["status"]) {
    const targets = records.filter((record) => selected.has(record.id));
    markBusy(targets.map((t) => t.id), true);
    const results = await Promise.allSettled(
      targets.map((record) =>
        apiRequest(`/programmes/${record.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(programmePayload({ ...programmeToForm(record), status })),
        }),
      ),
    );
    markBusy(targets.map((t) => t.id), false);
    const failed = results.filter((result) => result.status === "rejected").length;
    await reload();
    setSelected(new Set());
    if (failed) notify("error", `${failed} of ${targets.length} could not be updated.`);
    else notify("success", `${targets.length} programme${targets.length === 1 ? "" : "s"} marked ${label(status)}.`);
  }

  async function archive(ids: number[]) {
    setConfirmBusy(true);
    const results = await Promise.allSettled(
      ids.map((id) => apiRequest(`/programmes/${id}`, { method: "DELETE", token })),
    );
    const failed = results.filter((result) => result.status === "rejected").length;
    await reload();
    setSelected(new Set());
    setConfirm(null);
    setConfirmBusy(false);
    if (failed) notify("error", `${failed} of ${ids.length} could not be archived.`);
    else notify("success", ids.length === 1 ? "Programme archived." : `${ids.length} programmes archived.`);
  }

  function exportCsv() {
    downloadCsv(`jccf-programmes-${todayKey()}.csv`, [
      ["Title", "Category", "Status", "Start date", "End date", "Start time", "End time", "Venue", "Registration link", "Featured"],
      ...filtered.map((r) => [
        r.title,
        label(r.category),
        r.status,
        dateOnly(r.startDate),
        dateOnly(r.endDate),
        (r.startTime ?? "").slice(0, 5),
        (r.endTime ?? "").slice(0, 5),
        r.venue ?? "",
        r.registrationUrl ?? "",
        r.isFeatured ? "Yes" : "No",
      ]),
    ]);
  }

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setPeriod("all");
  }

  /* ------------------------------- render -------------------------------- */

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Programme management"
        description="Create and publish fellowship events."
        addLabel="Add programme"
        onAdd={() => openModal(emptyProgramme, null)}
        onExport={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      <StatTiles
        items={[
          { label: "All programmes", value: counts.all, onClick: clearFilters },
          { label: "Published", value: counts.published, onClick: () => setStatusFilter("published") },
          { label: "Drafts", value: counts.draft, onClick: () => setStatusFilter("draft") },
          {
            label: "Upcoming (published)",
            value: upcomingPublished,
            onClick: () => {
              setStatusFilter("published");
              setPeriod("upcoming");
            },
          },
        ]}
      />

      {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

      <section className="overflow-hidden rounded-2xl border border-[#e8eee9] bg-white">
        <div className="space-y-3 border-b border-[#edf0ed] p-5">
          <Toolbar query={query} onQuery={setQuery} placeholder="Search title, category or venue">
            <SmallSelect value={period} onChange={setPeriod} ariaLabel="Filter by date" className="lg:w-40">
              <option value="all">Any date</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
            </SmallSelect>
            <SmallSelect
              value={sort}
              onChange={(value) => setSort(value as ProgrammeSort)}
              ariaLabel="Sort programmes"
              className="lg:w-44"
            >
              <option value="date_desc">Newest first</option>
              <option value="date_asc">Oldest first</option>
              <option value="title">Title (A–Z)</option>
            </SmallSelect>
          </Toolbar>

          <FilterChips
            label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All", count: counts.all },
              ...programmeStatuses.map((status) => ({ value: status, label: status, count: counts[status] ?? 0 })),
            ]}
          />
        </div>

        <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
          <button type="button" onClick={() => void bulkStatus("published")} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#087443] shadow-sm hover:bg-[#f6fbf8]">
            Publish
          </button>
          <button type="button" onClick={() => void bulkStatus("draft")} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-sm hover:bg-gray-50">
            Move to draft
          </button>
          <button type="button" onClick={() => void bulkStatus("completed")} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#9a7410] shadow-sm hover:bg-[#fffdf3]">
            Mark completed
          </button>
          {adminOnly && (
            <button
              type="button"
              onClick={() => setConfirm({ kind: "archive", ids: Array.from(selected), name: `${selected.size} programmes` })}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow-sm hover:bg-red-50"
            >
              Archive
            </button>
          )}
        </BulkBar>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#f7faf7] text-xs text-[#65756b]">
              <tr>
                <th className="w-10 px-5 py-3">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={togglePage}
                    disabled={pageRows.length === 0}
                    aria-label="Select all on this page"
                    className="h-4 w-4 accent-[#087443]"
                  />
                </th>
                <th className={thClass}>Programme</th>
                <th className={thClass}>Date</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-center`}>Featured</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0ed]">
              {loading ? (
                <Skeleton columns={6} />
              ) : pageRows.length ? (
                pageRows.map((record) => {
                  const busy = busyIds.has(record.id);
                  const range =
                    record.endDate && dateOnly(record.endDate) !== dateOnly(record.startDate)
                      ? `${formatDate(record.startDate)} – ${formatDate(record.endDate)}`
                      : formatDate(record.startDate);
                  const time = record.startTime
                    ? `${formatTime(record.startTime)}${record.endTime ? ` – ${formatTime(record.endTime)}` : ""}`
                    : "";

                  return (
                    <tr key={record.id} className={selected.has(record.id) ? "bg-[#f6fbf8]" : undefined}>
                      <td className="px-5 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(record.id)}
                          onChange={() => toggleRow(record.id)}
                          aria-label={`Select ${record.title}`}
                          className="h-4 w-4 accent-[#087443]"
                        />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={record.imageUrl} name={record.title} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#17251d]">{record.title}</p>
                            <p className="mt-0.5 truncate text-xs capitalize text-gray-400">
                              {label(record.category)}
                              {record.venue ? ` · ${record.venue}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-gray-600">
                        <p>{range}</p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {time && `${time} · `}
                          {relativeLabel(dateOnly(record.startDate), record.endDate ? dateOnly(record.endDate) : null, today)}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <StatusSelect
                          value={record.status}
                          options={programmeStatuses}
                          disabled={busy}
                          ariaLabel={`Status for ${record.title}`}
                          onChange={(value) =>
                            void quickUpdate(record, { status: value as Programme["status"] }, `${record.title} marked ${label(value)}.`)
                          }
                        />
                      </td>
                      <td className="px-5 py-3 text-center">
                        <FeatureButton
                          featured={record.isFeatured}
                          disabled={busy}
                          name={record.title}
                          onClick={() =>
                            void quickUpdate(
                              record,
                              { isFeatured: !record.isFeatured },
                              record.isFeatured ? "Removed from featured." : "Marked as featured.",
                            )
                          }
                        />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openModal(programmeToForm(record), record)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5eae6] px-3 py-2 text-xs font-semibold text-gray-600 transition hover:border-[#087443] hover:text-[#087443]"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicate(record)}
                            aria-label={`Duplicate ${record.title}`}
                            title="Duplicate as a draft"
                            className="rounded-lg border border-[#e5eae6] px-2.5 text-gray-400 transition hover:border-[#087443] hover:text-[#087443]"
                          >
                            <Copy size={14} />
                          </button>
                          {adminOnly && (
                            <button
                              type="button"
                              onClick={() => setConfirm({ kind: "archive", ids: [record.id], name: record.title })}
                              aria-label={`Archive ${record.title}`}
                              title="Archive"
                              className="rounded-lg border border-[#e5eae6] px-2.5 text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-5 py-14 text-center">
                    <CalendarDays size={32} className="mx-auto text-gray-300" />
                    <p className="mt-3 font-semibold text-[#17251d]">
                      {records.length ? "No programmes match these filters" : "No programmes yet"}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      {records.length ? "Try another search or clear the filters." : "Add your first programme to get started."}
                    </p>
                    {filtersActive && records.length > 0 && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="mt-4 rounded-xl border border-[#d5e3d8] px-4 py-2 text-sm font-semibold text-[#087443] hover:bg-[#eaf5ee]"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </section>

      {modalOpen && (
        <Modal
          title={editing ? "Edit programme" : "Add programme"}
          subtitle={editing ? undefined : "New programmes are saved as drafts until you publish them."}
          onRequestClose={requestClose}
          paused={Boolean(confirm)}
        >
          <form onSubmit={(event) => void saveRecord(event)} noValidate className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
            <div className="sm:col-span-2">
              <ImageUpload
                label="Poster or cover image"
                alt={form.title || "Programme image"}
                shape="wide"
                value={form.imageUrl}
                onChange={(url) => set("imageUrl", url)}
                onBusyChange={setImageBusy}
                hint="A landscape image works best. JPG, PNG or WebP, up to 5 MB."
              />
              {errors.imageUrl && <p className="mt-1.5 text-xs text-red-600">{errors.imageUrl}</p>}
            </div>

            <Field label="Title *" error={errors.title} className="sm:col-span-2">
              <input
                value={form.title}
                onChange={(event) => set("title", event.target.value)}
                maxLength={200}
                aria-invalid={Boolean(errors.title)}
                className={`${inputClass} ${errors.title ? "border-red-300" : ""}`}
              />
            </Field>

            <Field label="Category">
              <select value={form.category} onChange={(event) => set("category", event.target.value)} className={`${inputClass} capitalize`}>
                {categories.map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Status">
              <select value={form.status} onChange={(event) => set("status", event.target.value as Programme["status"])} className={`${inputClass} capitalize`}>
                {programmeStatuses.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Start date *" error={errors.startDate}>
              <input type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} aria-invalid={Boolean(errors.startDate)} className={`${inputClass} ${errors.startDate ? "border-red-300" : ""}`} />
            </Field>

            <Field label="End date" error={errors.endDate} hint="Leave blank for a one-day programme.">
              <input type="date" value={form.endDate} min={form.startDate || undefined} onChange={(event) => set("endDate", event.target.value)} className={`${inputClass} ${errors.endDate ? "border-red-300" : ""}`} />
            </Field>

            <Field label="Start time">
              <input type="time" value={form.startTime} onChange={(event) => set("startTime", event.target.value)} className={inputClass} />
            </Field>

            <Field label="End time" error={errors.endTime}>
              <input type="time" value={form.endTime} onChange={(event) => set("endTime", event.target.value)} className={`${inputClass} ${errors.endTime ? "border-red-300" : ""}`} />
            </Field>

            <Field label="Venue">
              <input value={form.venue} onChange={(event) => set("venue", event.target.value)} maxLength={255} className={inputClass} />
            </Field>

            <Field label="Registration link" error={errors.registrationUrl}>
              <input type="url" value={form.registrationUrl} onChange={(event) => set("registrationUrl", event.target.value)} placeholder="https://…" className={`${inputClass} ${errors.registrationUrl ? "border-red-300" : ""}`} />
            </Field>

            <Field label="Description" className="sm:col-span-2" hint={`${form.description.length}/10000`}>
              <textarea value={form.description} onChange={(event) => set("description", event.target.value)} maxLength={10000} rows={4} className={`${inputClass} resize-y`} />
            </Field>

            <label className="flex items-center gap-2.5 text-sm text-gray-600 sm:col-span-2">
              <input type="checkbox" checked={form.isFeatured} onChange={(event) => set("isFeatured", event.target.checked)} className="h-4 w-4 accent-[#087443]" />
              Feature this programme
            </label>

            <div className="flex flex-col-reverse gap-3 border-t border-[#edf0ed] pt-5 sm:col-span-2 sm:flex-row sm:items-center sm:justify-end">
              {imageBusy && <p className="text-xs text-gray-400 sm:mr-auto">Wait for the image to finish uploading.</p>}
              <button type="button" onClick={requestClose} className="rounded-xl border border-[#e5eae6] px-5 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={saving || imageBusy} className="rounded-xl bg-[#087443] px-6 py-3 text-sm font-semibold text-white hover:bg-[#063d29] disabled:opacity-60">
                {saving ? "Saving…" : editing ? "Save changes" : "Create programme"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirm?.kind === "archive" && (
        <ConfirmDialog
          title={`Archive ${confirm.name}?`}
          message="Archived programmes disappear from the public site. This can't be undone from this screen."
          confirmLabel="Archive"
          danger
          busy={confirmBusy}
          onConfirm={() => void archive(confirm.ids)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "discard" && (
        <ConfirmDialog
          title="Discard your changes?"
          message="You have unsaved changes, including any image you uploaded. Closing now will discard them."
          confirmLabel="Discard"
          danger
          onConfirm={closeModal}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} onClose={dismiss} />
    </div>
  );
}

/* ========================================================================== */
/*  Administrations                                                            */
/* ========================================================================== */

type AdministrationForm = {
  name: string;
  status: Administration["status"];
  startDate: string;
  endDate: string;
  description: string;
  isFeatured: boolean;
};

const emptyAdministration: AdministrationForm = {
  name: "",
  status: "upcoming",
  startDate: "",
  endDate: "",
  description: "",
  isFeatured: false,
};

function administrationToForm(record: Administration): AdministrationForm {
  return {
    name: record.name,
    status: record.status,
    startDate: dateOnly(record.startDate),
    endDate: dateOnly(record.endDate),
    description: record.description ?? "",
    isFeatured: record.isFeatured,
  };
}

function administrationPayload(form: AdministrationForm) {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    startDate: form.startDate || null,
    endDate: form.endDate || null,
    status: form.status,
    isFeatured: form.isFeatured,
  };
}

type AdministrationErrors = Partial<Record<keyof AdministrationForm, string>>;

function validateAdministration(form: AdministrationForm): AdministrationErrors {
  const errors: AdministrationErrors = {};
  if (form.name.trim().length < 2) errors.name = "Enter the administration name.";
  if (form.startDate && form.endDate && form.endDate < form.startDate) {
    errors.endDate = "The end date can't be before the start date.";
  }
  return errors;
}

type AdministrationSort = "start_desc" | "start_asc" | "name";

function AdministrationsManager() {
  const { token, user } = useAuth();
  const adminOnly = user?.role === "super_admin";
  const { records, loading, error, reload } = useCatalog<Administration>("/administrations", token);
  const { toast, notify, dismiss } = useToast();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState<AdministrationSort>("start_desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<number>>(new Set());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Administration | null>(null);
  const [form, setForm] = useState<AdministrationForm>(emptyAdministration);
  const [errors, setErrors] = useState<AdministrationErrors>({});
  const [saving, setSaving] = useState(false);
  const initialForm = useRef("");

  const [confirm, setConfirm] = useState<
    { kind: "archive"; ids: number[]; name: string } | { kind: "discard" } | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { all: records.length };
    for (const status of administrationStatuses) byStatus[status] = 0;
    for (const record of records) byStatus[record.status] = (byStatus[record.status] ?? 0) + 1;
    return byStatus;
  }, [records]);

  const currentAdministration = records.find((record) => record.status === "current") ?? null;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return records
      .filter((record) => {
        if (statusFilter !== "all" && record.status !== statusFilter) return false;
        return !term || `${record.name} ${record.status}`.toLowerCase().includes(term);
      })
      .sort((a, b) => {
        if (sort === "name") return a.name.localeCompare(b.name);
        const diff = dateOnly(a.startDate).localeCompare(dateOnly(b.startDate));
        return sort === "start_asc" ? diff : -diff;
      });
  }, [records, query, statusFilter, sort]);

  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtersActive = query.trim() !== "" || statusFilter !== "all";

  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [query, statusFilter, sort]);

  useEffect(() => {
    const last = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page > last) setPage(last);
  }, [filtered.length, page]);

  const allOnPageSelected = pageRows.length > 0 && pageRows.every((row) => selected.has(row.id));

  function toggleRow(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of pageRows) {
        if (allOnPageSelected) next.delete(row.id);
        else next.add(row.id);
      }
      return next;
    });
  }

  const isDirty = modalOpen && JSON.stringify(form) !== initialForm.current;

  function openModal(next: AdministrationForm, record: Administration | null) {
    setEditing(record);
    setForm(next);
    setErrors({});
    initialForm.current = JSON.stringify(next);
    setModalOpen(true);
  }

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditing(null);
    setConfirm(null);
    setErrors({});
  }, []);

  function requestClose() {
    if (saving) return;
    if (isDirty) setConfirm({ kind: "discard" });
    else closeModal();
  }

  function set<K extends keyof AdministrationForm>(key: K, value: AdministrationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateAdministration(form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await apiRequest(editing ? `/administrations/${editing.id}` : "/administrations", {
        method: editing ? "PATCH" : "POST",
        token,
        body: JSON.stringify(administrationPayload(form)),
      });
      await reload();
      notify("success", editing ? "Administration updated." : "Administration created.");
      closeModal();
    } catch (saveError) {
      notify("error", saveError instanceof Error ? saveError.message : "Unable to save administration.");
    } finally {
      setSaving(false);
    }
  }

  function markBusy(ids: number[], busy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (busy) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function quickUpdate(record: Administration, changes: Partial<AdministrationForm>, success: string) {
    markBusy([record.id], true);
    try {
      await apiRequest(`/administrations/${record.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(administrationPayload({ ...administrationToForm(record), ...changes })),
      });
      await reload();
      notify("success", success);
    } catch (updateError) {
      notify("error", updateError instanceof Error ? updateError.message : "Unable to update administration.");
    } finally {
      markBusy([record.id], false);
    }
  }

  async function archive(ids: number[]) {
    setConfirmBusy(true);
    const results = await Promise.allSettled(
      ids.map((id) => apiRequest(`/administrations/${id}`, { method: "DELETE", token })),
    );
    const failed = results.filter((result) => result.status === "rejected").length;
    await reload();
    setSelected(new Set());
    setConfirm(null);
    setConfirmBusy(false);
    if (failed) notify("error", `${failed} of ${ids.length} could not be archived.`);
    else notify("success", ids.length === 1 ? "Administration archived." : `${ids.length} administrations archived.`);
  }

  function exportCsv() {
    downloadCsv(`jccf-administrations-${todayKey()}.csv`, [
      ["Name", "Status", "Start date", "End date", "Featured"],
      ...filtered.map((r) => [r.name, r.status, dateOnly(r.startDate), dateOnly(r.endDate), r.isFeatured ? "Yes" : "No"]),
    ]);
  }

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
  }

  const otherCurrent =
    form.status === "current" && currentAdministration && currentAdministration.id !== editing?.id
      ? currentAdministration
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Administration management"
        description="Manage current, upcoming and archived leadership terms."
        addLabel="Add administration"
        onAdd={() => openModal(emptyAdministration, null)}
        onExport={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      <StatTiles
        items={[
          { label: "All administrations", value: counts.all, onClick: clearFilters },
          { label: "Current", value: counts.current, onClick: () => setStatusFilter("current") },
          { label: "Upcoming", value: counts.upcoming, onClick: () => setStatusFilter("upcoming") },
          { label: "Past", value: counts.past, onClick: () => setStatusFilter("past") },
        ]}
      />

      {!loading && !currentAdministration && records.length > 0 && (
        <p className="rounded-xl bg-[#fffbeb] px-4 py-3 text-xs text-amber-800">
          No administration is marked as current, so the public site shows "Not currently published". Set one to
          Current using the status menu below.
        </p>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

      <section className="overflow-hidden rounded-2xl border border-[#e8eee9] bg-white">
        <div className="space-y-3 border-b border-[#edf0ed] p-5">
          <Toolbar query={query} onQuery={setQuery} placeholder="Search administrations">
            <SmallSelect
              value={sort}
              onChange={(value) => setSort(value as AdministrationSort)}
              ariaLabel="Sort administrations"
              className="lg:w-44"
            >
              <option value="start_desc">Newest first</option>
              <option value="start_asc">Oldest first</option>
              <option value="name">Name (A–Z)</option>
            </SmallSelect>
          </Toolbar>

          <FilterChips
            label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All", count: counts.all },
              ...administrationStatuses.map((status) => ({ value: status, label: status, count: counts[status] ?? 0 })),
            ]}
          />
        </div>

        {adminOnly && (
          <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
            <button
              type="button"
              onClick={() => setConfirm({ kind: "archive", ids: Array.from(selected), name: `${selected.size} administrations` })}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow-sm hover:bg-red-50"
            >
              Archive
            </button>
          </BulkBar>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#f7faf7] text-xs text-[#65756b]">
              <tr>
                {adminOnly && (
                  <th className="w-10 px-5 py-3">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={togglePage}
                      disabled={pageRows.length === 0}
                      aria-label="Select all on this page"
                      className="h-4 w-4 accent-[#087443]"
                    />
                  </th>
                )}
                <th className={thClass}>Name</th>
                <th className={thClass}>Tenure</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-center`}>Featured</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0ed]">
              {loading ? (
                <Skeleton columns={adminOnly ? 6 : 5} />
              ) : pageRows.length ? (
                pageRows.map((record) => {
                  const busy = busyIds.has(record.id);
                  const tenure = record.startDate
                    ? `${formatDate(record.startDate)}${record.endDate ? ` – ${formatDate(record.endDate)}` : " – Present"}`
                    : "Dates not set";

                  return (
                    <tr key={record.id} className={selected.has(record.id) ? "bg-[#f6fbf8]" : undefined}>
                      {adminOnly && (
                        <td className="px-5 py-3">
                          <input
                            type="checkbox"
                            checked={selected.has(record.id)}
                            onChange={() => toggleRow(record.id)}
                            aria-label={`Select ${record.name}`}
                            className="h-4 w-4 accent-[#087443]"
                          />
                        </td>
                      )}
                      <td className="px-5 py-3">
                        <p className="font-medium text-[#17251d]">{record.name}</p>
                        {record.description && (
                          <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-gray-400">{record.description}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-gray-600">{tenure}</td>
                      <td className="px-5 py-3">
                        <StatusSelect
                          value={record.status}
                          options={administrationStatuses}
                          disabled={busy}
                          ariaLabel={`Status for ${record.name}`}
                          onChange={(value) =>
                            void quickUpdate(record, { status: value as Administration["status"] }, `${record.name} marked ${value}.`)
                          }
                        />
                      </td>
                      <td className="px-5 py-3 text-center">
                        <FeatureButton
                          featured={record.isFeatured}
                          disabled={busy}
                          name={record.name}
                          onClick={() =>
                            void quickUpdate(
                              record,
                              { isFeatured: !record.isFeatured },
                              record.isFeatured ? "Removed from featured." : "Marked as featured.",
                            )
                          }
                        />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openModal(administrationToForm(record), record)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5eae6] px-3 py-2 text-xs font-semibold text-gray-600 transition hover:border-[#087443] hover:text-[#087443]"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          {adminOnly && (
                            <button
                              type="button"
                              onClick={() => setConfirm({ kind: "archive", ids: [record.id], name: record.name })}
                              aria-label={`Archive ${record.name}`}
                              title="Archive"
                              className="rounded-lg border border-[#e5eae6] px-2.5 text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={adminOnly ? 6 : 5} className="px-5 py-14 text-center">
                    <CalendarDays size={32} className="mx-auto text-gray-300" />
                    <p className="mt-3 font-semibold text-[#17251d]">
                      {records.length ? "No administrations match these filters" : "No administrations yet"}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      {records.length ? "Try another search or clear the filters." : "Add the first leadership term to get started."}
                    </p>
                    {filtersActive && records.length > 0 && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="mt-4 rounded-xl border border-[#d5e3d8] px-4 py-2 text-sm font-semibold text-[#087443] hover:bg-[#eaf5ee]"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </section>

      {modalOpen && (
        <Modal
          title={editing ? "Edit administration" : "Add administration"}
          onRequestClose={requestClose}
          paused={Boolean(confirm)}
        >
          <form onSubmit={(event) => void saveRecord(event)} noValidate className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
            <Field label="Administration name *" error={errors.name} className="sm:col-span-2">
              <input
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
                maxLength={150}
                aria-invalid={Boolean(errors.name)}
                className={`${inputClass} ${errors.name ? "border-red-300" : ""}`}
              />
            </Field>

            <Field label="Status" className="sm:col-span-2">
              <select value={form.status} onChange={(event) => set("status", event.target.value as Administration["status"])} className={`${inputClass} capitalize`}>
                {administrationStatuses.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              {otherCurrent && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                  “{otherCurrent.name}” is already the current administration. Mark it as past first so only one is
                  current.
                </p>
              )}
            </Field>

            <Field label="Start date">
              <input type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} className={inputClass} />
            </Field>

            <Field label="End date" error={errors.endDate}>
              <input type="date" value={form.endDate} min={form.startDate || undefined} onChange={(event) => set("endDate", event.target.value)} className={`${inputClass} ${errors.endDate ? "border-red-300" : ""}`} />
            </Field>

            <Field label="Description" className="sm:col-span-2" hint={`${form.description.length}/5000`}>
              <textarea value={form.description} onChange={(event) => set("description", event.target.value)} maxLength={5000} rows={4} className={`${inputClass} resize-y`} />
            </Field>

            <label className="flex items-center gap-2.5 text-sm text-gray-600 sm:col-span-2">
              <input type="checkbox" checked={form.isFeatured} onChange={(event) => set("isFeatured", event.target.checked)} className="h-4 w-4 accent-[#087443]" />
              Feature this administration
            </label>

            <div className="flex justify-end gap-3 border-t border-[#edf0ed] pt-5 sm:col-span-2">
              <button type="button" onClick={requestClose} className="rounded-xl border border-[#e5eae6] px-5 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-xl bg-[#087443] px-6 py-3 text-sm font-semibold text-white hover:bg-[#063d29] disabled:opacity-60">
                {saving ? "Saving…" : editing ? "Save changes" : "Create administration"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirm?.kind === "archive" && (
        <ConfirmDialog
          title={`Archive ${confirm.name}?`}
          message="Archived administrations are removed from the public site. This can't be undone from this screen."
          confirmLabel="Archive"
          danger
          busy={confirmBusy}
          onConfirm={() => void archive(confirm.ids)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "discard" && (
        <ConfirmDialog
          title="Discard your changes?"
          message="You have unsaved changes. Closing now will discard them."
          confirmLabel="Discard"
          danger
          onConfirm={closeModal}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} onClose={dismiss} />
    </div>
  );
}

/* ========================================================================== */
/*  Route switch                                                               */
/* ========================================================================== */

export default function AdminCatalogPage() {
  const location = useLocation();
  const isProgrammes = location.pathname.endsWith("/programmes");
  // Different component types remount on route change, so filters and forms never leak between the two.
  return isProgrammes ? <ProgrammesManager /> : <AdministrationsManager />;
}