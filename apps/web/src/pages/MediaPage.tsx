import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  Search,
  X,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SiteBanner from "../components/SiteBanner";
import PageMeta from "../components/PageMeta";
import { API_BASE_URL, apiRequest } from "../api/client";

/* -------------------------------------------------------------------------- */
/*  Types & helpers                                                            */
/* -------------------------------------------------------------------------- */

type MediaItem = {
  id: number;
  title: string;
  category: string;
  image: string;
  description: string;
  isVideo: boolean;
};

type MediaApiRecord = {
  id: number;
  title: string;
  category: string;
  fileUrl: string;
  mimeType: string | null;
};

const serif = "font-['Playfair_Display',Georgia,serif]";
const container = "mx-auto max-w-6xl px-6 sm:px-8";
const ALL = "All media";
const PAGE_SIZE = 12;

const inputClass =
  "mt-1.5 w-full rounded-lg border border-[#DDE6DF] bg-white px-3.5 py-2.5 text-sm font-normal text-[#17251D] outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/20";

function categoryLabel(category: string) {
  return category.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function readParam(key: string, fallback = "") {
  return new URLSearchParams(window.location.search).get(key) ?? fallback;
}

function SectionLabel({
  children,
  light = false,
}: {
  children: React.ReactNode;
  light?: boolean;
}) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className={`h-px w-8 ${light ? "bg-[#F7D94A]" : "bg-[#087443]"}`} />
      <span
        className={`text-[13px] font-medium tracking-wide ${light ? "text-[#F7D94A]" : "text-[#087443]"}`}
      >
        {children}
      </span>
    </div>
  );
}

/** Thumbnail that survives a broken image instead of showing a blank box. */
function Thumb({ item, className = "" }: { item: MediaItem; className?: string }) {
  const [failed, setFailed] = useState(false);

  if (item.isVideo || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gradient-to-br from-[#087443] to-[#063D29] text-[#F7D94A]`}
      >
        {item.isVideo ? <Play size={30} /> : <Camera size={28} />}
      </div>
    );
  }

  return (
    <img
      src={item.image}
      alt={item.title}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} object-cover`}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Lightbox (keyboard: Esc, ← →)                                              */
/* -------------------------------------------------------------------------- */

function Lightbox({
  items,
  index,
  onChange,
  onClose,
}: {
  items: MediaItem[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const item = items[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      trigger?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && hasPrev) onChange(index - 1);
      if (event.key === "ArrowRight" && hasNext) onChange(index + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, hasPrev, hasNext, onChange, onClose]);

  const navButton =
    "absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A]";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 sm:p-8"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close preview"
        className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A]"
      >
        <X size={22} />
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onChange(index - 1);
        }}
        disabled={!hasPrev}
        className={`${navButton} left-3 sm:left-6`}
        aria-label="Previous media"
      >
        <ChevronLeft size={24} />
      </button>

      <div className="w-full max-w-4xl" onClick={(event) => event.stopPropagation()}>
        <div className="overflow-hidden rounded-xl bg-[#17251D]">
          {item.isVideo ? (
            <video
              key={item.id}
              src={item.image}
              controls
              autoPlay
              className="max-h-[70vh] w-full"
            />
          ) : (
            <img
              src={item.image}
              alt={item.title}
              className="max-h-[70vh] w-full object-contain"
            />
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 px-1 pt-4 text-white sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F7D94A]">{item.category}</p>
            <h3 className={`${serif} mt-1 text-xl font-medium sm:text-2xl`}>{item.title}</h3>
            <p className="mt-1 text-sm text-white/60">{item.description}</p>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <a
              href={item.image}
              target="_blank"
              rel="noreferrer"
              download
              className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A]"
            >
              <Download size={14} /> Open original
            </a>
            <p className="text-xs text-white/50">
              {index + 1} / {items.length}
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onChange(index + 1);
        }}
        disabled={!hasNext}
        className={`${navButton} right-3 sm:right-6`}
        aria-label="Next media"
      >
        <ChevronRight size={24} />
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function MediaPage() {
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [activeFilter, setActiveFilter] = useState(() => readParam("type", ALL));
  const [search, setSearch] = useState(() => readParam("q"));
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const [requestPending, setRequestPending] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestSent, setRequestSent] = useState(false);
  const [detailsLength, setDetailsLength] = useState(0);

  useEffect(() => {
    let active = true;
    setMediaLoading(true);
    setLoadError("");

    apiRequest<{ success: boolean; data: MediaApiRecord[] }>("/media/public")
      .then((response) => {
        if (!active) return;
        const apiOrigin = API_BASE_URL.replace(/\/api\/?$/, "");
        setMediaItems(
          (response.data ?? []).map((asset) => ({
            id: asset.id,
            title: asset.title,
            category: categoryLabel(asset.category),
            image: asset.fileUrl.startsWith("http")
              ? asset.fileUrl
              : `${apiOrigin}${asset.fileUrl}`,
            description: `${categoryLabel(asset.category)} from the JCCF media collection.`,
            isVideo: Boolean(asset.mimeType?.startsWith("video/")),
          })),
        );
      })
      .catch((error: unknown) => {
        console.warn("Unable to load public media.", error);
        if (active) setLoadError("The gallery is temporarily unavailable. Please try again.");
      })
      .finally(() => {
        if (active) setMediaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  // Filters come from the categories that actually exist.
  const filters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of mediaItems) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return [
      [ALL, mediaItems.length] as const,
      ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
    ];
  }, [mediaItems]);

  // Keep the URL shareable and reset paging when filters change.
  useEffect(() => {
    const params = new URLSearchParams();
    if (activeFilter !== ALL) params.set("type", activeFilter);
    if (search.trim()) params.set("q", search.trim());
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
    setVisibleCount(PAGE_SIZE);
  }, [activeFilter, search]);

  const filteredMedia = useMemo(() => {
    const term = search.trim().toLowerCase();
    return mediaItems.filter((item) => {
      const matchesFilter = activeFilter === ALL || item.category === activeFilter;
      const matchesSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, search, mediaItems]);

  const shown = filteredMedia.slice(0, visibleCount);
  const filtersActive = activeFilter !== ALL || search.trim() !== "";

  const closeLightbox = useCallback(() => setSelectedIndex(null), []);

  async function submitMediaRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setRequestPending(true);
    setRequestError("");
    try {
      await apiRequest("/media-requests", {
        method: "POST",
        body: JSON.stringify({
          requesterName: formData.get("requesterName"),
          requesterEmail: formData.get("requesterEmail") || null,
          requestType: formData.get("requestType"),
          programmeName: formData.get("programmeName") || null,
          description: formData.get("description"),
          deadline: formData.get("deadline") || null,
        }),
      });
      form.reset();
      setDetailsLength(0);
      setRequestSent(true);
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Unable to submit your request. Please try again.",
      );
    } finally {
      setRequestPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="Media Gallery | JCCF Unioffa"
        description="Browse approved photos, flyers and media from the JCCF University of Offa fellowship community."
      />
      <SiteBanner />
      <Navbar />

      <main>
        {/* HERO */}
        <section className="relative overflow-hidden bg-[#052F21] py-16 text-white sm:py-20">
          <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-5 -top-5 h-52 w-52 rounded-full border border-[#F7D94A]/15" />

          <div className={`${container} relative`}>
            <nav
              aria-label="Breadcrumb"
              className="mb-8 flex items-center gap-2 text-sm text-white/60"
            >
              <a href="/" className="transition hover:text-white">
                Home
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-white" aria-current="page">
                Media vault
              </span>
            </nav>

            <div className="max-w-2xl">
              <SectionLabel light>Memories that connect us</SectionLabel>

              <h1
                className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]`}
              >
                Every moment{" "}
                <span className="italic text-[#F7D94A]">tells a story.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
                Explore moments from our fellowship journey: gatherings,
                worship, special events and memories that remind us of the
                community we share.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#gallery"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#063D29] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#052F21]"
                >
                  Explore the gallery <ArrowRight size={16} />
                </a>
                <a
                  href="#request-media"
                  className="inline-flex items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#052F21]"
                >
                  Request media support
                </a>
              </div>
            </div>
          </div>
        </section>

        <div className="h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />

        {/* GALLERY */}
        <section id="gallery" className="scroll-mt-24 py-14 sm:py-20">
          <div className={container}>
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <SectionLabel>Our collection</SectionLabel>
                <h2 className={`${serif} text-3xl font-medium tracking-tight sm:text-4xl`}>
                  The media vault
                </h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-[#718078]">
                  Every picture captures a moment, together they tell the story of
                  our fellowship across gatherings and administrations.
                </p>
              </div>

              <div className="relative w-full md:max-w-xs">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A5AEA7]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search the gallery"
                  aria-label="Search the gallery"
                  className="w-full rounded-full border border-[#DDE6DF] bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/20"
                />
              </div>
            </div>

            {/* FILTERS */}
            {filters.length > 2 && (
              <div
                className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-2"
                role="group"
                aria-label="Filter by type"
              >
                {filters.map(([filter, count]) => {
                  const selected = activeFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setActiveFilter(filter)}
                      aria-pressed={selected}
                      className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                        selected
                          ? "border-[#087443] bg-[#EAF5EE] text-[#087443]"
                          : "border-[#DDE6DF] bg-white text-[#647168] hover:border-[#B7D9C2]"
                      }`}
                    >
                      {filter}
                      <span className="ml-1.5 text-[#A5AEA7]">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6" aria-live="polite">
              {mediaLoading ? (
                <div
                  className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
                  role="status"
                  aria-label="Loading media"
                >
                  {Array.from({ length: 8 }).map((_, n) => (
                    <div key={n} className="aspect-[4/3] animate-pulse rounded-xl bg-[#E4EFE6]" />
                  ))}
                </div>
              ) : loadError ? (
                <div className="py-16 text-center" role="alert">
                  <Camera size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>Gallery unavailable</h3>
                  <p className="mt-2 text-sm text-[#718078]">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => setRetryKey((value) => value + 1)}
                    className="mt-5 rounded-full bg-[#087443] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#063D29]"
                  >
                    Try again
                  </button>
                </div>
              ) : shown.length > 0 ? (
                <>
                  <p className="mb-4 text-xs text-[#718078]">
                    Showing {shown.length} of {filteredMedia.length}{" "}
                    {filteredMedia.length === 1 ? "item" : "items"}
                  </p>

                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                    {shown.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedIndex(index)}
                        aria-label={`Open ${item.title}`}
                        className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-[#EAF4EE] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2"
                      >
                        <Thumb
                          item={item}
                          className="absolute inset-0 h-full w-full transition duration-500 motion-safe:group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#052F21]/85 via-transparent to-transparent opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100" />
                        <div className="absolute inset-x-0 bottom-0 translate-y-1 p-3.5 text-white opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                          <p className="text-[11px] font-medium text-[#F7D94A]">{item.category}</p>
                          <h3 className="mt-0.5 line-clamp-1 text-sm font-semibold">{item.title}</h3>
                        </div>
                      </button>
                    ))}
                  </div>

                  {shown.length < filteredMedia.length && (
                    <div className="mt-8 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                        className="rounded-full border border-[#D5E3D8] px-6 py-2.5 text-sm font-semibold text-[#087443] transition hover:bg-[#EAF5EE]"
                      >
                        Show more
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-16 text-center">
                  <Camera size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>
                    {mediaItems.length ? "No media found" : "No media published yet"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#718078]">
                    {mediaItems.length
                      ? "Try another search term or select a different type."
                      : "Approved photos and flyers will appear here after the first upload."}
                  </p>
                  {filtersActive && mediaItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setActiveFilter(ALL);
                      }}
                      className="mt-5 rounded-full border border-[#D5E3D8] px-5 py-2 text-sm font-semibold text-[#087443] hover:bg-[#EAF5EE]"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* MEDIA REQUESTS (single, merged section) */}
        <section id="request-media" className="scroll-mt-24 bg-[#F0F5F0] py-16 sm:py-20">
          <div className={`${container} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
            <div>
              <SectionLabel>Media support</SectionLabel>
              <h2
                className={`${serif} text-3xl font-medium leading-tight tracking-tight sm:text-4xl`}
              >
                Need a flyer, photo or coverage?
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-7 text-[#647168]">
                Tell the media team what your programme needs. Requests go
                straight into the review queue, and we will follow up using the
                contact details you give us.
              </p>
            </div>

            {requestSent ? (
              <div
                role="status"
                className="flex flex-col items-start justify-center rounded-2xl border border-[#DFE8E1] bg-white p-8 sm:p-10"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAF5EE] text-[#087443]">
                  <Check size={22} />
                </span>
                <h3 className={`${serif} mt-5 text-2xl font-medium text-[#173A26]`}>
                  Request received
                </h3>
                <p className="mt-2 max-w-md text-sm leading-7 text-[#647168]">
                  Your request has been submitted. The media team will review it
                  and get back to you.
                </p>
                <button
                  type="button"
                  onClick={() => setRequestSent(false)}
                  className="mt-6 rounded-full border border-[#D5E3D8] px-5 py-2 text-sm font-semibold text-[#087443] hover:bg-[#EAF5EE]"
                >
                  Send another request
                </button>
              </div>
            ) : (
              <form
                onSubmit={submitMediaRequest}
                className="grid gap-4 rounded-2xl border border-[#DFE8E1] bg-white p-6 sm:grid-cols-2 sm:p-8"
              >
                <label className="text-xs font-semibold text-[#4A5D52]">
                  Your name
                  <input
                    name="requesterName"
                    required
                    minLength={2}
                    maxLength={150}
                    autoComplete="name"
                    className={inputClass}
                  />
                </label>
                <label className="text-xs font-semibold text-[#4A5D52]">
                  Email address
                  <input
                    name="requesterEmail"
                    type="email"
                    autoComplete="email"
                    className={inputClass}
                  />
                </label>
                <label className="text-xs font-semibold text-[#4A5D52]">
                  Request type
                  <select name="requestType" required className={inputClass}>
                    <option value="flyer_design">Flyer design</option>
                    <option value="photography">Event photography</option>
                    <option value="video">Video coverage</option>
                    <option value="announcement">Announcement artwork</option>
                    <option value="other">Other media support</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#4A5D52]">
                  Programme or event
                  <input name="programmeName" maxLength={200} className={inputClass} />
                </label>
                <label className="text-xs font-semibold text-[#4A5D52] sm:col-span-2">
                  <span className="flex items-baseline justify-between">
                    Request details
                    <span className="font-normal text-[#A5AEA7]">{detailsLength}/5000</span>
                  </span>
                  <textarea
                    name="description"
                    required
                    minLength={10}
                    maxLength={5000}
                    rows={4}
                    onChange={(event) => setDetailsLength(event.target.value.length)}
                    placeholder="What do you need, and where or when is it happening?"
                    className={`${inputClass} resize-y`}
                  />
                </label>
                <label className="text-xs font-semibold text-[#4A5D52]">
                  Preferred deadline
                  <input
                    name="deadline"
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    className={inputClass}
                  />
                </label>
                <div className="flex flex-col items-start justify-end gap-3">
                  <button
                    disabled={requestPending}
                    className="inline-flex items-center gap-2 rounded-full bg-[#087443] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#063D29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2 disabled:opacity-60"
                  >
                    {requestPending ? "Submitting…" : "Submit request"}
                    <ArrowRight size={16} />
                  </button>
                </div>
                {requestError && (
                  <p role="alert" className="text-xs text-red-700 sm:col-span-2">
                    {requestError}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      </main>

      <Footer />

      {selectedIndex !== null && shown[selectedIndex] && (
        <Lightbox
          items={shown}
          index={selectedIndex}
          onChange={setSelectedIndex}
          onClose={closeLightbox}
        />
      )}
    </div>
  );
}