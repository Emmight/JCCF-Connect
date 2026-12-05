import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  Users,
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

type Administration = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  status: "upcoming" | "current" | "past";
};

type Executive = {
  id: number;
  administrationId: number;
  fullName: string;
  position: string;
  photoUrl: string | null;
  biography: string | null;
  administrationName: string;
  administrationSlug: string;
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const serif = "font-['Playfair_Display',Georgia,serif]";
const container = "mx-auto max-w-6xl px-6 sm:px-8";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#063D29]";

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function formatDate(value: string | null) {
  if (!value) return "Date not set";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Date not set";
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function period(administration: Administration) {
  if (!administration.startDate) return "Dates not set";
  return `${formatDate(administration.startDate)} – ${
    administration.endDate ? formatDate(administration.endDate) : "Present"
  }`;
}

function plural(count: number) {
  return `${count} ${count === 1 ? "executive" : "executives"}`;
}

/**
 * Accepts absolute URLs (https://...), root paths (/uploads/...), data URIs
 * and bare paths (uploads/...). If your photos are stored on the API server
 * rather than the website, set VITE_ASSET_BASE_URL (e.g. https://api.example.com)
 * and relative paths will be prefixed with it.
 */
function resolveMedia(url: string | null | undefined) {
  if (!url) return null;
  const value = url.trim();
  if (!value) return null;
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:")) return value;
  const base = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined) ?? "";
  const path = value.startsWith("/") ? value : `/${value}`;
  return `${base.replace(/\/$/, "")}${path}`;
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

/** Shows the real photo. Falls back to initials only if there is no photo or it fails to load. */
function LeaderPhoto({
  executive,
  className = "",
  initialsSize = "text-5xl",
}: {
  executive: Executive;
  className?: string;
  initialsSize?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = resolveMedia(executive.photoUrl);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Portrait of ${executive.fullName}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${className} object-cover object-top`}
      />
    );
  }

  return (
    <div
      className={`${className} flex items-center justify-center bg-gradient-to-br from-[#087443] to-[#063D29] ${serif} ${initialsSize} font-medium text-[#F7D94A]`}
      aria-label={executive.fullName}
    >
      {initials(executive.fullName)}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Executive detail dialog (previous / next, arrow keys, focus return)        */
/* -------------------------------------------------------------------------- */

function ExecutiveDialog({
  executives,
  index,
  onChange,
  onClose,
}: {
  executives: Executive[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const executive = executives[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const hasPrev = index > 0;
  const hasNext = index < executives.length - 1;

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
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

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#042D20]/80 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={executive.fullName}
        onClick={(event) => event.stopPropagation()}
        className="relative grid max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl md:grid-cols-[0.85fr_1.15fr]"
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

        <LeaderPhoto
          executive={executive}
          className="h-60 w-full md:h-full md:min-h-[420px]"
          initialsSize="text-6xl"
        />

        <div className="flex flex-col overflow-y-auto p-7 sm:p-9">
          <p className="text-sm font-medium text-[#087443]">
            {executive.position}
          </p>
          <h3 className={`${serif} mt-2 text-2xl font-medium text-[#173A26] sm:text-3xl`}>
            {executive.fullName}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            {executive.administrationName}
          </p>

          <div className="my-5 h-0.5 w-10 rounded-full bg-[#E44732]" />

          <div className="flex-1">
            {executive.biography ? (
              <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
                {executive.biography}
              </p>
            ) : (
              <p className="text-sm leading-7 text-slate-500">
                A full biography has not been published yet.
              </p>
            )}
          </div>

          {executives.length > 1 && (
            <div className="mt-7 flex items-center justify-between border-t border-[#EEF2EE] pt-4">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => onChange(index - 1)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#087443] transition hover:text-[#E44732] disabled:cursor-not-allowed disabled:text-slate-300"
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="text-xs text-slate-400">
                {index + 1} of {executives.length}
              </span>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => onChange(index + 1)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#087443] transition hover:text-[#E44732] disabled:cursor-not-allowed disabled:text-slate-300"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

function LeadershipPage() {
  const [administrations, setAdministrations] = useState<Administration[]>([]);
  const [executives, setExecutives] = useState<Executive[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [adminSlug, setAdminSlug] = useState(
    () => new URLSearchParams(window.location.search).get("admin") ?? "",
  );
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    Promise.all([
      apiRequest<{ success: boolean; data: Administration[] }>("/administrations"),
      apiRequest<{ success: boolean; data: Executive[] }>("/executives"),
    ])
      .then(([administrationResponse, executiveResponse]) => {
        if (!active) return;
        setAdministrations(administrationResponse.data ?? []);
        setExecutives(executiveResponse.data ?? []);
      })
      .catch((error: unknown) =>
        setLoadError(
          error instanceof Error ? error.message : "Unable to load leadership records.",
        ),
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  // Current first, then upcoming, then past (newest first)
  const orderedAdministrations = useMemo(() => {
    const rank = { current: 0, upcoming: 1, past: 2 } as const;
    return [...administrations].sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return (b.startDate ?? "").localeCompare(a.startDate ?? "");
    });
  }, [administrations]);

  const currentAdministration =
    administrations.find((administration) => administration.status === "current") ?? null;

  const activeAdministration =
    orderedAdministrations.find((administration) => administration.slug === adminSlug) ??
    currentAdministration ??
    orderedAdministrations[0] ??
    null;

  const countsByAdministration = useMemo(() => {
    const map = new Map<number, number>();
    for (const executive of executives) {
      map.set(executive.administrationId, (map.get(executive.administrationId) ?? 0) + 1);
    }
    return map;
  }, [executives]);

  const team = useMemo(
    () =>
      executives.filter(
        (executive) => executive.administrationId === activeAdministration?.id,
      ),
    [executives, activeAdministration?.id],
  );

  const visibleTeam = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return team;
    return team.filter((executive) =>
      `${executive.fullName} ${executive.position}`.toLowerCase().includes(needle),
    );
  }, [team, search]);

  const pastCount = administrations.filter((a) => a.status === "past").length;
  const currentCount = currentAdministration
    ? (countsByAdministration.get(currentAdministration.id) ?? 0)
    : 0;

  const chooseAdministration = useCallback((slug: string) => {
    setAdminSlug(slug);
    setSearch("");
    setSelectedIndex(null);
    const params = new URLSearchParams(window.location.search);
    params.set("admin", slug);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString()}${window.location.hash}`,
    );
  }, []);

  const closeDialog = useCallback(() => setSelectedIndex(null), []);

  const isCurrent = activeAdministration?.status === "current";

  return (
    <main className="min-h-screen bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="Leadership | JCCF Unioffa"
        description="Meet current JCCF University of Offa leaders and explore the fellowship's administration archive."
      />
      <SiteBanner />
      <Navbar />

      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden bg-[#063D29] py-16 text-white sm:py-20">
        <div className="absolute -right-32 -top-40 h-[420px] w-[420px] rounded-full border border-white/10" />
        <div className="absolute -right-16 -top-24 h-[290px] w-[290px] rounded-full border border-[#F7D94A]/15" />

        <div className={`${container} relative`}>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm text-white/60"
          >
            <a href="/" className="transition hover:text-white">
              Home
            </a>
            <ChevronRight size={14} aria-hidden="true" />
            <span className="text-[#F7D94A]" aria-current="page">
              Leadership
            </span>
          </nav>

          <div className="mt-10 max-w-2xl">
            <p className="mb-5 flex items-center gap-2 text-sm font-medium text-white/80">
              <Users size={15} className="text-[#F7D94A]" />
              Our leadership
            </p>

            <h1
              className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]`}
            >
              People called <span className="italic text-[#F7D94A]">to serve.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
              Meet the people entrusted with serving the JCCF University of Offa
              community, and explore the administrations that have shaped our
              fellowship's journey.
            </p>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#directory"
              className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#173A26] transition hover:bg-white ${focusRing}`}
            >
              Meet the team <ArrowDown size={16} />
            </a>
            {pastCount > 0 && (
              <a
                href="#directory"
                onClick={() => {
                  const past = orderedAdministrations.find((a) => a.status === "past");
                  if (past) chooseAdministration(past.slug);
                }}
                className={`inline-flex items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10 ${focusRing}`}
              >
                Browse past administrations
              </a>
            )}
          </div>
        </div>

        {!loading && !loadError && (
          <dl className={`${container} relative mt-12 grid gap-x-10 gap-y-3 border-t border-white/10 pt-5 text-sm sm:grid-cols-3`}>
            <div className="flex items-baseline gap-3">
              <dt className="text-white/50">Serving now</dt>
              <dd className="font-medium text-white">{plural(currentCount)}</dd>
            </div>
            <div className="flex items-baseline gap-3">
              <dt className="text-white/50">Past</dt>
              <dd className="font-medium text-white">{pastCount} on record</dd>
            </div>
            {currentAdministration && (
              <div className="flex items-baseline gap-3">
                <dt className="text-white/50">Current tenure</dt>
                <dd className="font-medium text-[#F7D94A]">
                  {currentAdministration.name}
                </dd>
              </div>
            )}
          </dl>
        )}

        <div className="absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Directory                                                           */}
      {/* ------------------------------------------------------------------ */}
      <section id="directory" className="scroll-mt-24 py-14 sm:py-20">
        <div className={container}>
          <SectionLabel>Administrations</SectionLabel>
          <h2
            className={`${serif} text-3xl font-medium tracking-tight text-[#173A26] sm:text-4xl`}
          >
            Every administration leaves a legacy.
          </h2>

          {loadError && (
            <div role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
              {loadError}
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="ml-3 font-semibold underline underline-offset-4"
              >
                Try again
              </button>
            </div>
          )}

          {/* Administration switcher */}
          {!loadError && (
            <div
              role="tablist"
              aria-label="Administrations"
              className="-mx-1 mt-8 flex gap-2 overflow-x-auto px-1 pb-2"
            >
              {loading
                ? [0, 1, 2].map((n) => (
                    <div
                      key={n}
                      aria-hidden="true"
                      className="h-10 w-32 shrink-0 animate-pulse rounded-full bg-[#E4EFE6]"
                    />
                  ))
                : orderedAdministrations.map((administration) => {
                    const selected = administration.id === activeAdministration?.id;
                    return (
                      <button
                        key={administration.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => chooseAdministration(administration.slug)}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                          selected
                            ? "border-[#063D29] bg-[#063D29] text-white"
                            : "border-[#DDE6DF] bg-white text-[#647168] hover:border-[#B7D9C2]"
                        }`}
                      >
                        {administration.status === "current" && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#F7D94A]" />
                        )}
                        {administration.name}
                      </button>
                    );
                  })}
            </div>
          )}

          {/* Selected administration summary */}
          {!loading && !loadError && activeAdministration && (
            <div className="mt-6 grid gap-6 rounded-2xl bg-[#063D29] p-7 text-white sm:p-9 md:grid-cols-[1.4fr_0.6fr] md:items-end">
              <div>
                <p className="flex items-center gap-2 text-sm font-medium text-[#F7D94A]">
                  {isCurrent && <span className="h-2 w-2 rounded-full bg-[#F7D94A]" />}
                  {isCurrent
                    ? "Current administration"
                    : activeAdministration.status === "upcoming"
                      ? "Upcoming administration"
                      : "Past administration"}
                </p>
                <h3 className={`${serif} mt-2 text-3xl font-medium sm:text-4xl`}>
                  {activeAdministration.name}
                </h3>
                <p className="mt-3 max-w-lg text-sm leading-7 text-white/65">
                  {activeAdministration.description ??
                    "Details about this administration have not been published yet."}
                </p>
              </div>

              <div className="space-y-2 border-white/15 text-sm md:border-l md:pl-8">
                <p className="flex items-center gap-2 text-white/80">
                  <CalendarDays size={15} className="text-[#F7D94A]" />
                  {period(activeAdministration)}
                </p>
                <p className="text-white/55">
                  {team.length
                    ? `${plural(team.length)} on record`
                    : "No executives published"}
                </p>
              </div>
            </div>
          )}

          {/* Executives */}
          {!loading && !loadError && activeAdministration && (
            <div className="mt-12">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h3 className={`${serif} text-2xl font-medium text-[#173A26] sm:text-3xl`}>
                    Meet the executives
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Select a card to read the full profile.
                  </p>
                </div>

                {team.length > 4 && (
                  <div className="relative w-full sm:max-w-xs">
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search by name or position"
                      aria-label="Search executives"
                      className="w-full rounded-full border border-[#DDE6DF] bg-white py-2.5 pl-10 pr-4 text-sm text-[#173A26] placeholder:text-slate-400 focus:border-[#087443] focus:outline-none focus:ring-2 focus:ring-[#087443]/20"
                    />
                  </div>
                )}
              </div>

              {visibleTeam.length ? (
                <div
                  aria-live="polite"
                  className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
                >
                  {visibleTeam.map((executive, index) => (
                    <button
                      key={executive.id}
                      type="button"
                      onClick={() => setSelectedIndex(index)}
                      className="group relative overflow-hidden rounded-2xl bg-[#063D29] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2"
                    >
                      <LeaderPhoto
                        executive={executive}
                        className="aspect-[4/5] w-full transition duration-500 motion-safe:group-hover:scale-[1.03]"
                        initialsSize="text-5xl"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#042D20] via-[#042D20]/15 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-4">
                        <p className="text-xs font-medium text-[#F7D94A]">
                          {executive.position}
                        </p>
                        <h4 className={`${serif} mt-1 text-lg font-medium leading-snug text-white`}>
                          {executive.fullName}
                        </h4>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-8 rounded-xl border border-dashed border-[#DFE9E1] bg-white p-8 text-sm text-slate-500">
                  {team.length === 0 ? (
                    "No executives have been published for this administration."
                  ) : (
                    <>
                      No executives match "{search}".{" "}
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="font-semibold text-[#087443] underline underline-offset-4"
                      >
                        Clear search
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Empty: nothing published at all */}
          {!loading && !loadError && administrations.length === 0 && (
            <p className="mt-8 rounded-xl border border-dashed border-[#DFE9E1] bg-white p-8 text-sm text-slate-500">
              No administration records have been published yet.
            </p>
          )}

          {/* Loading skeleton */}
          {loading && (
            <div
              className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="aspect-[4/5] animate-pulse rounded-2xl bg-[#E4EFE6]"
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* CTA                                                                 */}
      {/* ------------------------------------------------------------------ */}
      <section className="px-6 pb-20 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-2xl bg-[#063D29] px-8 py-10 text-white sm:px-12 lg:flex-row lg:items-center">
          <div>
            <p className="text-sm font-medium text-[#F7D94A]">JCCF Connect</p>
            <h2 className={`${serif} mt-2 max-w-xl text-2xl font-medium sm:text-3xl`}>
              Be part of the fellowship story.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-7 text-white/65">
              Discover our community, activities and opportunities to serve
              alongside the people on this page.
            </p>
          </div>

          <a
            href="/programmes"
            className={`inline-flex shrink-0 items-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#173A26] transition hover:bg-white ${focusRing}`}
          >
            Explore JCCF <ArrowRight size={16} />
          </a>
        </div>
      </section>

      <Footer />

      {selectedIndex !== null && visibleTeam[selectedIndex] && (
        <ExecutiveDialog
          executives={visibleTeam}
          index={selectedIndex}
          onChange={setSelectedIndex}
          onClose={closeDialog}
        />
      )}
    </main>
  );
}

export default LeadershipPage;