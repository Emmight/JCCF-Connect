import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Search,
  Share2,
  X,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SiteBanner from "../components/SiteBanner";
import PageMeta from "../components/PageMeta";
import { apiRequest } from "../api/client";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type AnnouncementRecord = {
  id: number;
  title: string;
  summary?: string | null;
  content?: string | null;
  category?: string | null;
  status?: string;
  isFeatured?: boolean;
  publishedAt?: string | null;
  // Optional cover image fields, used if your API provides any of them.
  imageUrl?: string | null;
  coverImageUrl?: string | null;
  photoUrl?: string | null;
};

type Update = {
  id: number;
  category: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  iso: string;
  featured: boolean;
  image: string | null;
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const serif = "font-['Playfair_Display',Georgia,serif]";
const container = "mx-auto max-w-6xl px-6 sm:px-8";
const ALL = "All updates";
const PAGE_SIZE = 9;

const defaultCategories = [ALL, "Announcements", "Events", "News", "Notices"];

const categoryLabels: Record<string, string> = {
  announcement: "Announcements",
  event: "Events",
  news: "News",
  notice: "Notices",
};

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#052F21]";

function formatAnnouncementDate(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Supports absolute URLs, root paths and bare paths. Set VITE_ASSET_BASE_URL if images live on the API server. */
function resolveMedia(url: string | null | undefined) {
  if (!url) return null;
  const value = url.trim();
  if (!value) return null;
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:")) return value;
  const base = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined) ?? "";
  const path = value.startsWith("/") ? value : `/${value}`;
  return `${base.replace(/\/$/, "")}${path}`;
}

function readParam(key: string, fallback = "") {
  return new URLSearchParams(window.location.search).get(key) ?? fallback;
}

function writeParams(values: Record<string, string>) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const search = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`,
  );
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

/** Real cover image when available; otherwise an on-brand panel with the JCCF emblem. */
function Cover({ src, className = "" }: { src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#087443] via-[#063D29] to-[#042D20]`}
      aria-hidden="true"
    >
      <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full border border-white/10" />
      <div className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full border border-[#F7D94A]/20" />
      <img
        src="/images/jccf-logo.png"
        alt=""
        className="relative h-16 w-16 object-contain opacity-90"
      />
    </div>
  );
}

/** Share with the native sheet when available (phones), otherwise copy the link. */
function ShareButton({ id, title }: { id: number; title: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}?post=${id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* user cancelled or clipboard blocked */
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex items-center gap-2 rounded-full border border-[#D5E3D8] px-4 py-2 text-xs font-semibold text-[#087443] transition hover:bg-[#EAF5EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
    >
      {copied ? <Check size={14} /> : <Share2 size={14} />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Detail dialog                                                              */
/* -------------------------------------------------------------------------- */

function UpdateDialog({ item, onClose }: { item: Update; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      trigger?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#042D20]/80 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#173A26] shadow transition hover:bg-[#F7D94A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
        >
          <X size={17} />
        </button>

        <Cover src={item.image} className="h-44 w-full shrink-0 sm:h-56" />

        <div className="overflow-y-auto p-7 sm:p-9">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#087443]">
            <span className="rounded-full bg-[#EAF4EE] px-3 py-1">{item.category}</span>
            {item.date && <span className="text-slate-500">{item.date}</span>}
          </div>
          <h3 className={`${serif} mt-4 text-2xl font-medium leading-tight text-[#173A26] sm:text-3xl`}>
            {item.title}
          </h3>
          <div className="my-5 h-0.5 w-10 rounded-full bg-[#E44732]" />
          <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
            {item.content || item.excerpt}
          </p>
          <div className="mt-7 border-t border-[#EEF2EE] pt-5">
            <ShareButton id={item.id} title={item.title} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function AnnouncementsPage() {
  const [activeCategory, setActiveCategory] = useState(() => readParam("cat", ALL));
  const [search, setSearch] = useState(() => readParam("q"));
  const [announcements, setAnnouncements] = useState<Update[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [selected, setSelected] = useState<Update | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const deepLinkHandled = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");

    apiRequest<{ success: boolean; data: AnnouncementRecord[] }>("/announcements")
      .then((response) => {
        if (!active) return;

        const live: Update[] = (response.data ?? []).map((item) => {
          const body = item.content?.trim() ?? "";
          return {
            id: item.id,
            category: item.category
              ? (categoryLabels[item.category.toLowerCase()] ?? item.category)
              : "Announcements",
            title: item.title,
            excerpt: item.summary || body || "A fellowship update from JCCF.",
            content: body,
            date: formatAnnouncementDate(item.publishedAt),
            iso: item.publishedAt ?? "",
            featured: Boolean(item.isFeatured),
            image: resolveMedia(item.imageUrl ?? item.coverImageUrl ?? item.photoUrl),
          };
        });

        // Newest first
        live.sort((a, b) => b.iso.localeCompare(a.iso));
        setAnnouncements(live);
      })
      .catch((error) => {
        console.warn("Unable to load announcements from API.", error);
        if (active) setLoadError("Updates are temporarily unavailable. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  // Open a shared link (?post=12) once the data arrives.
  useEffect(() => {
    if (loading || deepLinkHandled.current || announcements.length === 0) return;
    deepLinkHandled.current = true;
    const id = Number(readParam("post"));
    if (!id) return;
    const match = announcements.find((item) => item.id === id);
    if (match) setSelected(match);
  }, [loading, announcements]);

  const openUpdate = useCallback((item: Update) => {
    setSelected(item);
    writeParams({ post: String(item.id) });
  }, []);

  const closeUpdate = useCallback(() => {
    setSelected(null);
    writeParams({ post: "" });
  }, []);

  useEffect(() => {
    writeParams({
      q: search.trim(),
      cat: activeCategory === ALL ? "" : activeCategory,
    });
    setVisibleCount(PAGE_SIZE);
  }, [search, activeCategory]);

  const categories = useMemo(() => {
    const present = new Set(announcements.map((item) => item.category));
    const base = defaultCategories.filter((c) => c === ALL || present.has(c));
    const extra = Array.from(present).filter((c) => !defaultCategories.includes(c));
    return [...base, ...extra];
  }, [announcements]);

  const countFor = (category: string) =>
    category === ALL
      ? announcements.length
      : announcements.filter((item) => item.category === category).length;

  const filtersActive = search.trim() !== "" || activeCategory !== ALL;
  const featured = announcements.find((item) => item.featured) ?? null;
  const showFeatured = Boolean(featured) && !filtersActive;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return announcements.filter((item) => {
      const matchesCategory = activeCategory === ALL || item.category === activeCategory;
      const matchesSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.excerpt.toLowerCase().includes(term) ||
        item.content.toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, announcements, search]);

  // The featured update sits above the list. While filtering it joins the list like any other.
  const listItems =
    showFeatured && featured ? filtered.filter((item) => item.id !== featured.id) : filtered;
  const shown = listItems.slice(0, visibleCount);

  function clearFilters() {
    setSearch("");
    setActiveCategory(ALL);
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="Fellowship Updates | JCCF Unioffa"
        description="Read official announcements, notices, event updates and news from JCCF at the University of Offa."
      />
      <SiteBanner />
      <Navbar />

      <main>
        {/* Hero */}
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
                Announcements
              </span>
            </nav>

            <div className="max-w-2xl">
              <SectionLabel light>What's happening</SectionLabel>

              <h1
                className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]`}
              >
                The latest from{" "}
                <span className="italic text-[#F7D94A]">our fellowship.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
                Official announcements, important notices, event updates and
                stories from the JCCF University of Offa community, all in one
                place.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#updates"
                  className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#063D29] transition hover:bg-white ${focusRing}`}
                >
                  Read the updates <ArrowRight size={16} />
                </a>
                <a
                  href="/programmes"
                  className={`inline-flex items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10 ${focusRing}`}
                >
                  See programmes
                </a>
              </div>
            </div>
          </div>
        </section>

        <div className="h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />

        {/* Featured */}
        {showFeatured && featured && (
          <section className="pt-14 sm:pt-16">
            <div className={container}>
              <SectionLabel>Featured update</SectionLabel>

              <article className="grid overflow-hidden rounded-2xl border border-[#E8ECE8] bg-white md:grid-cols-[1fr_1.1fr]">
                <div className="relative min-h-[240px] overflow-hidden md:min-h-[340px]">
                  <Cover src={featured.image} className="absolute inset-0 h-full w-full" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#052F21]/40 to-transparent" />
                </div>

                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#087443]">
                    <span className="rounded-full bg-[#F7D94A] px-3 py-1 text-[#063D29]">
                      Featured
                    </span>
                    <span className="rounded-full bg-[#EAF4EE] px-3 py-1">{featured.category}</span>
                    {featured.date && <span className="text-slate-500">{featured.date}</span>}
                  </div>

                  <h2 className={`${serif} mt-5 text-2xl font-medium leading-tight sm:text-3xl`}>
                    {featured.title}
                  </h2>

                  <p className="mt-4 line-clamp-4 text-sm leading-7 text-[#718078]">
                    {featured.excerpt}
                  </p>

                  <button
                    type="button"
                    onClick={() => openUpdate(featured)}
                    className="mt-6 inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#087443] transition hover:text-[#E44732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2"
                  >
                    Read the full update <ArrowRight size={16} />
                  </button>
                </div>
              </article>
            </div>
          </section>
        )}

        {/* Updates board */}
        <section id="updates" className="scroll-mt-24 py-14 sm:py-20">
          <div className={container}>
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <SectionLabel>The update board</SectionLabel>
                <h2 className={`${serif} text-3xl font-medium tracking-tight sm:text-4xl`}>
                  Latest updates
                </h2>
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
                  placeholder="Search updates"
                  aria-label="Search updates"
                  className="w-full rounded-full border border-[#DDE6DF] bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/20"
                />
              </div>
            </div>

            {/* Category filters */}
            {categories.length > 2 && (
              <div
                className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-2"
                role="group"
                aria-label="Filter by category"
              >
                {categories.map((category) => {
                  const selected = activeCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setActiveCategory(category)}
                      aria-pressed={selected}
                      className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                        selected
                          ? "border-[#087443] bg-[#EAF5EE] text-[#087443]"
                          : "border-[#DDE6DF] bg-white text-[#647168] hover:border-[#B7D9C2]"
                      }`}
                    >
                      {category}
                      <span className="ml-1.5 text-[#A5AEA7]">{countFor(category)}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6 border-t border-[#E8ECE8]" aria-live="polite">
              {loading ? (
                <div className="py-16 text-center" role="status">
                  <span className="mx-auto block h-7 w-7 animate-spin rounded-full border-2 border-[#D9E7DC] border-t-[#087443]" />
                  <p className="mt-4 text-sm text-[#718078]">Loading fellowship updates…</p>
                </div>
              ) : loadError ? (
                <div className="py-16 text-center" role="alert">
                  <Bell size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>Updates unavailable</h3>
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
                  <p className="py-4 text-xs text-[#718078]">
                    Showing {shown.length} of {listItems.length}{" "}
                    {listItems.length === 1 ? "update" : "updates"}
                  </p>

                  <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                    {shown.map((item) => (
                      <li key={item.id} className="border-t border-[#EEF0ED] first:border-t-0 md:[&:nth-child(2)]:border-t-0">
                        <button
                          type="button"
                          onClick={() => openUpdate(item)}
                          className="group grid w-full grid-cols-[88px_1fr] gap-5 py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
                        >
                          <Cover
                            src={item.image}
                            className="h-[88px] w-[88px] rounded-xl"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <span className="font-medium text-[#087443]">{item.category}</span>
                              {item.date && (
                                <span className="inline-flex items-center gap-1.5 text-[#89948C]">
                                  <CalendarDays size={12} />
                                  {item.date}
                                </span>
                              )}
                            </div>
                            <h3
                              className={`${serif} mt-1.5 text-lg font-medium leading-snug text-[#173A26] transition group-hover:text-[#087443]`}
                            >
                              {item.title}
                            </h3>
                            <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-[#718078]">
                              {item.excerpt}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>

                  {shown.length < listItems.length && (
                    <div className="mt-8 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                        className="rounded-full border border-[#D5E3D8] px-6 py-2.5 text-sm font-semibold text-[#087443] transition hover:bg-[#EAF5EE]"
                      >
                        Show more updates
                      </button>
                    </div>
                  )}
                </>
              ) : filtersActive || announcements.length === 0 ? (
                <div className="py-16 text-center">
                  <Search size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>
                    {announcements.length ? "No updates found" : "No updates published yet"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#718078]">
                    {announcements.length
                      ? "Try another search term or select a different category."
                      : "Official fellowship news and notices will appear here when they are published."}
                  </p>
                  {announcements.length > 0 && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-5 rounded-full border border-[#D5E3D8] px-5 py-2 text-sm font-semibold text-[#087443] hover:bg-[#EAF5EE]"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-[#718078]">
                  The featured update above is the only one published right now. New
                  updates will appear here.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-6 pb-20 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 rounded-2xl bg-[#EAF4EE] px-8 py-10 sm:px-12 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mb-2 text-sm font-medium text-[#087443]">Stay in the loop</p>
              <h2 className={`${serif} text-2xl font-medium text-[#173A26] sm:text-3xl`}>
                There's more to come.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-7 text-[#647168]">
                Check back regularly for important fellowship information and
                upcoming activities. New notices are posted here first.
              </p>
            </div>

            <a
              href="/programmes"
              className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#087443] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#063D29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2"
            >
              Explore programmes <ArrowRight size={16} />
            </a>
          </div>
        </section>
      </main>

      <Footer />

      {selected && <UpdateDialog item={selected} onClose={closeUpdate} />}
    </div>
  );
}