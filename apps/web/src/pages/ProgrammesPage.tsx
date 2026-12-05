import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Heart,
  MapPin,
  Mic2,
  Music2,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";

import { apiRequest } from "../api/client";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SiteBanner from "../components/SiteBanner";
import PageMeta from "../components/PageMeta";

/* -------------------------------------------------------------------------- */
/*  Types & constants                                                          */
/* -------------------------------------------------------------------------- */

type ProgrammeRecord = {
  id: number;
  title: string;
  category: string;
  description?: string | null;
  startDate?: string | null;
  venue?: string | null;
  imageUrl?: string | null;
  status?: string;
};

type Period = "upcoming" | "past" | "all";

const serif = "font-['Playfair_Display',Georgia,serif]";

const iconByCategory: Record<string, typeof BookOpen> = {
  worship: Music2,
  prayer: Heart,
  bible_study: BookOpen,
  conference: Mic2,
  seminar: Mic2,
  outreach: Sparkles,
  fellowship: Users,
  other: BookOpen,
};

const accentByCategory: Record<string, string> = {
  worship: "bg-[#FFF8DB] text-[#9A7410]",
  prayer: "bg-[#FFF0EC] text-[#E44732]",
  bible_study: "bg-[#EAF4EE] text-[#087443]",
  conference: "bg-[#F3ECFA] text-[#8054A6]",
  seminar: "bg-[#F3ECFA] text-[#8054A6]",
  outreach: "bg-[#EAF4EE] text-[#087443]",
  fellowship: "bg-[#EEF1FA] text-[#475A9A]",
  other: "bg-[#EAF4EE] text-[#087443]",
};

const periods: { value: Period; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "all", label: "All" },
];

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function formatCategory(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function toDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateParts(value?: string | null) {
  const date = toDate(value);
  if (!date) return null;
  const fmt = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(date);
  return {
    day: fmt({ day: "numeric" }),
    month: fmt({ month: "short" }),
    weekday: fmt({ weekday: "long" }),
    full: fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    group: fmt({ month: "long", year: "numeric" }),
  };
}

function todayKey() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function compact(value: string) {
  return value.replace(/-/g, "");
}

function nextDay(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function googleCalendarUrl(p: ProgrammeRecord) {
  const start = (p.startDate ?? "").slice(0, 10);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: p.title,
    dates: `${compact(start)}/${compact(nextDay(start))}`,
    details: p.description ?? "JCCF University of Offa programme",
    location: p.venue ?? "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function downloadIcs(p: ProgrammeRecord) {
  const start = (p.startDate ?? "").slice(0, 10);
  const escape = (text: string) =>
    text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//JCCF Unioffa//Programmes//EN",
    "BEGIN:VEVENT",
    `UID:programme-${p.id}@jccf-unioffa`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${compact(start)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(start))}`,
    `SUMMARY:${escape(p.title)}`,
    p.description ? `DESCRIPTION:${escape(p.description)}` : "",
    p.venue ? `LOCATION:${escape(p.venue)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${p.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function readParam(key: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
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

const container = "mx-auto max-w-6xl px-6 sm:px-8";

/* -------------------------------------------------------------------------- */
/*  Programme row                                                              */
/* -------------------------------------------------------------------------- */

function ProgrammeRow({
  programme,
  past,
}: {
  programme: ProgrammeRecord;
  past: boolean;
}) {
  const [open, setOpen] = useState(false);
  const category = programme.category || "other";
  const Icon = iconByCategory[category] ?? BookOpen;
  const accent = accentByCategory[category] ?? accentByCategory.other;
  const parts = dateParts(programme.startDate);
  const description =
    programme.description ||
    "Further programme details will be shared by the fellowship.";
  const long = description.length > 170;

  return (
    <li
      className={`grid grid-cols-[3.25rem_1fr] gap-5 py-6 sm:grid-cols-[4rem_1fr_auto] sm:gap-6 ${past ? "opacity-80" : ""}`}
    >
      <div className="text-center">
        <p className={`${serif} text-3xl font-medium leading-none text-[#173A26]`}>
          {parts?.day ?? "–"}
        </p>
        <p className="mt-1 text-xs font-medium text-[#E44732]">
          {parts?.month ?? "TBA"}
        </p>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-semibold text-[#173A26]">
            {programme.title}
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${accent}`}
          >
            <Icon size={12} />
            {formatCategory(category)}
          </span>
        </div>

        <p
          className={`mt-2 max-w-xl text-sm leading-7 text-[#647168] ${open ? "" : "line-clamp-2"}`}
        >
          {description}
        </p>
        {long && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#087443] hover:text-[#E44732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
          >
            {open ? "Show less" : "Read more"}
            <ChevronDown
              size={13}
              className={`transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#718078]">
          {parts && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={13} className="text-[#E44732]" />
              {parts.full}
            </span>
          )}
          {programme.venue && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} className="text-[#087443]" />
              {programme.venue}
            </span>
          )}
        </div>
      </div>

      {parts && !past && (
        <div className="col-start-2 flex items-start gap-2 sm:col-start-auto sm:flex-col sm:items-end">
          <button
            type="button"
            onClick={() => downloadIcs(programme)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D5E3D8] px-3.5 py-1.5 text-xs font-semibold text-[#087443] transition hover:border-[#087443] hover:bg-[#EAF5EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
          >
            <CalendarPlus size={13} />
            Add to calendar
          </button>
          <a
            href={googleCalendarUrl(programme)}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-[#718078] underline-offset-4 hover:text-[#087443] hover:underline"
          >
            Google Calendar
          </a>
        </div>
      )}
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function ProgrammesPage() {
  const [programmes, setProgrammes] = useState<ProgrammeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [period, setPeriod] = useState<Period>(() => {
    const value = readParam("when", "upcoming");
    return value === "past" || value === "all" ? value : "upcoming";
  });
  const [category, setCategory] = useState(() => readParam("type", "all"));
  const [query, setQuery] = useState(() => readParam("q", ""));
  const [periodTouched, setPeriodTouched] = useState(
    () => new URLSearchParams(window.location.search).has("when"),
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");

    apiRequest<{ success: boolean; data: ProgrammeRecord[] }>("/programmes")
      .then((response) => {
        if (active) setProgrammes(response.data ?? []);
      })
      .catch((error) => {
        console.warn("Unable to load programmes from API.", error);
        if (active)
          setLoadError("Programmes are temporarily unavailable. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  const today = todayKey();

  const isPast = (p: ProgrammeRecord) =>
    Boolean(p.startDate) && (p.startDate as string).slice(0, 10) < today;

  const counts = useMemo(
    () => ({
      upcoming: programmes.filter((p) => !isPast(p)).length,
      past: programmes.filter(isPast).length,
      all: programmes.length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [programmes, today],
  );

  // If nothing is upcoming, show everything instead of an empty page
  // (unless the visitor has already chosen a tab).
  useEffect(() => {
    if (!loading && !periodTouched && counts.upcoming === 0 && counts.all > 0) {
      setPeriod("all");
    }
  }, [loading, periodTouched, counts.upcoming, counts.all]);

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of programmes) {
      const key = p.category || "other";
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [programmes]);

  // Keep the shareable URL in sync with the filters.
  useEffect(() => {
    const params = new URLSearchParams();
    if (period !== "upcoming") params.set("when", period);
    if (category !== "all") params.set("type", category);
    if (query.trim()) params.set("q", query.trim());
    const search = params.toString();
    const next = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", next);
  }, [period, category, query]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return programmes
      .filter((p) => {
        if (period === "upcoming" && isPast(p)) return false;
        if (period === "past" && !isPast(p)) return false;
        if (category !== "all" && (p.category || "other") !== category) return false;
        if (needle) {
          const haystack = `${p.title} ${p.description ?? ""} ${p.venue ?? ""} ${formatCategory(p.category || "")}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const A = a.startDate ? a.startDate.slice(0, 10) : "9999-12-31";
        const B = b.startDate ? b.startDate.slice(0, 10) : "9999-12-31";
        return period === "past" ? B.localeCompare(A) : A.localeCompare(B);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programmes, period, category, query, today]);

  const groups = useMemo(() => {
    const map = new Map<string, ProgrammeRecord[]>();
    for (const p of filtered) {
      const label = dateParts(p.startDate)?.group ?? "Date to be announced";
      map.set(label, [...(map.get(label) ?? []), p]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const filtersActive = category !== "all" || query.trim() !== "";

  function clearFilters() {
    setCategory("all");
    setQuery("");
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="Programmes & Events | JCCF Unioffa"
        description="Explore fellowship activities, programmes and upcoming events at Joint Christian Campus Fellowship, University of Offa."
      />
      <SiteBanner />
      <Navbar />

      <main>
        {/* HERO */}
        <section className="relative overflow-hidden bg-[#052F21] py-16 text-white sm:py-20">
          <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-10 -top-14 h-52 w-52 rounded-full border border-[#F7D94A]/15" />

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
                Programmes
              </span>
            </nav>

            <div className="max-w-2xl">
              <SectionLabel light>Growing together in Christ</SectionLabel>

              <h1
                className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]`}
              >
                Faith in action.{" "}
                <span className="italic text-[#F7D94A]">
                  Purpose in every gathering.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
                Every gathering is a chance to grow, connect, worship and become
                more grounded in Christ. Find the next one and add it to your
                calendar.
              </p>

              <a
                href="#programmes"
                className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#063D29] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#052F21]"
              >
                Browse programmes <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        <div className="h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />

        {/* PROGRAMMES */}
        <section id="programmes" className="scroll-mt-24 py-14 sm:py-20">
          <div className={container}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <SectionLabel>What we do</SectionLabel>
                <h2
                  className={`${serif} text-3xl font-medium tracking-tight sm:text-4xl`}
                >
                  Our programmes
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-6 text-[#647168]">
                Different expressions of one shared commitment: knowing Christ
                and making Him known.
              </p>
            </div>

            {/* Toolbar */}
            <div className="mt-8 space-y-4 border-y border-[#E8ECE8] py-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div
                  role="tablist"
                  aria-label="Programme period"
                  className="inline-flex w-fit rounded-full bg-[#EEF3EF] p-1"
                >
                  {periods.map((item) => {
                    const selected = period === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => {
                          setPeriod(item.value);
                          setPeriodTouched(true);
                        }}
                        className={`rounded-full px-4 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                          selected
                            ? "bg-[#063D29] text-white shadow-sm"
                            : "text-[#647168] hover:text-[#173A26]"
                        }`}
                      >
                        {item.label}
                        <span
                          className={`ml-1.5 text-xs ${selected ? "text-[#F7D94A]" : "text-[#A5AEA7]"}`}
                        >
                          {counts[item.value]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full md:max-w-xs">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A5AEA7]"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search programmes or venues"
                    aria-label="Search programmes"
                    className="w-full rounded-full border border-[#DDE6DF] bg-white py-2.5 pl-10 pr-9 text-sm text-[#173A26] placeholder:text-[#A5AEA7] focus:border-[#087443] focus:outline-none focus:ring-2 focus:ring-[#087443]/20"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#718078] hover:bg-[#EEF3EF]"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {categories.length > 1 && (
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                  {[["all", programmes.length] as const, ...categories].map(
                    ([key, count]) => {
                      const selected = category === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setCategory(key)}
                          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                            selected
                              ? "border-[#087443] bg-[#EAF5EE] text-[#087443]"
                              : "border-[#DDE6DF] bg-white text-[#647168] hover:border-[#B7D9C2]"
                          }`}
                        >
                          {key === "all" ? "All types" : formatCategory(key)}
                          <span className="ml-1.5 text-[#A5AEA7]">{count}</span>
                        </button>
                      );
                    },
                  )}
                </div>
              )}
            </div>

            {/* Results */}
            <div aria-live="polite" className="mt-2">
              {loading ? (
                <div className="py-16 text-center" role="status">
                  <span className="mx-auto block h-7 w-7 animate-spin rounded-full border-2 border-[#D9E7DC] border-t-[#087443]" />
                  <p className="mt-4 text-sm text-[#718078]">
                    Loading fellowship programmes…
                  </p>
                </div>
              ) : loadError ? (
                <div className="py-16 text-center" role="alert">
                  <CalendarDays size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>
                    Programmes unavailable
                  </h3>
                  <p className="mt-2 text-sm text-[#718078]">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => setRetryKey((value) => value + 1)}
                    className="mt-5 rounded-full bg-[#087443] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#063D29]"
                  >
                    Try again
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-16 text-center">
                  <CalendarDays size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>
                    {programmes.length === 0
                      ? "No programmes published yet"
                      : "Nothing matches these filters"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#718078]">
                    {programmes.length === 0
                      ? "Confirmed fellowship programmes will appear here as soon as they are announced."
                      : period === "upcoming" && !filtersActive
                        ? "There are no upcoming programmes right now. Check the past programmes or come back soon."
                        : "Try a different search, type or period."}
                  </p>
                  {programmes.length > 0 && (
                    <div className="mt-5 flex justify-center gap-3">
                      {filtersActive && (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="rounded-full border border-[#D5E3D8] px-5 py-2 text-sm font-semibold text-[#087443] hover:bg-[#EAF5EE]"
                        >
                          Clear filters
                        </button>
                      )}
                      {period !== "all" && (
                        <button
                          type="button"
                          onClick={() => {
                            setPeriod("all");
                            setPeriodTouched(true);
                          }}
                          className="rounded-full bg-[#087443] px-5 py-2 text-sm font-semibold text-white hover:bg-[#063D29]"
                        >
                          Show all programmes
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <p className="py-4 text-xs text-[#718078]">
                    Showing {filtered.length}{" "}
                    {filtered.length === 1 ? "programme" : "programmes"}
                  </p>

                  {groups.map(([label, items]) => (
                    <div key={label} className="mb-6">
                      <h3 className="border-b border-[#E8ECE8] pb-2 text-sm font-semibold text-[#087443]">
                        {label}
                      </h3>
                      <ul className="divide-y divide-[#EEF0ED]">
                        {items.map((programme) => (
                          <ProgrammeRow
                            key={programme.id}
                            programme={programme}
                            past={isPast(programme)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </section>

        {/* STAY CONNECTED */}
        <section className="px-6 pb-20 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 rounded-2xl bg-[#EAF4EE] px-8 py-10 sm:px-12 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mb-2 text-sm font-medium text-[#087443]">
                Stay connected
              </p>
              <h2
                className={`${serif} text-2xl font-medium text-[#173A26] sm:text-3xl`}
              >
                Don't miss what is happening.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-7 text-[#647168]">
                Keep up with fellowship announcements, special programmes and
                upcoming events on our updates page.
              </p>
            </div>

            <a
              href="/announcements"
              className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#087443] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#063D29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2"
            >
              View announcements <ArrowRight size={16} />
            </a>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}