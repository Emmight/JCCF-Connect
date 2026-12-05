import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Cake,
  ChevronDown,
  Gift,
  MessageCircle,
  PartyPopper,
  Search,
  Users,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SiteBanner from "../components/SiteBanner";
import PageMeta from "../components/PageMeta";
import { apiRequest } from "../api/client";

/* -------------------------------------------------------------------------- */
/*  Types & helpers                                                            */
/* -------------------------------------------------------------------------- */

type BirthdayMember = {
  id: number;
  name: string;
  role: string;
  date: string;
  month: number;
  day: number;
};

type BirthdayApiRecord = { id: number; fullName: string; month: number; day: number };

const serif = "font-['Playfair_Display',Georgia,serif]";
const container = "mx-auto max-w-6xl px-6 sm:px-8";
const UPCOMING_PREVIEW = 6;

const monthNames = [
  "All months",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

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

function BirthdayAvatar({ name, className }: { name: string; className: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-[#EAF4EE] font-semibold text-[#087443] ${className}`}
    >
      {initials}
    </div>
  );
}

/**
 * Days until the next occurrence of a birthday (0 = today).
 * A 29 February birthday is celebrated on the last day of February in non-leap years.
 */
function getDaysUntil(month: number, day: number) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const occurrence = (year: number) => {
    const date = new Date(year, month - 1, day);
    return date.getMonth() === month - 1 ? date : new Date(year, month, 0);
  };

  let next = occurrence(today.getFullYear());
  if (next < today) next = occurrence(today.getFullYear() + 1);

  return Math.round((next.getTime() - today.getTime()) / 86400000);
}

function daysLabel(days: number) {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function wishLink(name: string) {
  const first = name.trim().split(/\s+/)[0];
  const text = `Happy birthday, ${first}! 🎉 Wishing you God's grace, wisdom and favour in this new chapter. From your JCCF UNIOFFA family.`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function WishButton({ name, light = false }: { name: string; light?: boolean }) {
  return (
    <a
      href={wishLink(name)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Send birthday wishes to ${name} on WhatsApp`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
        light
          ? "border-white/35 text-white hover:bg-white/10"
          : "border-[#D5E3D8] text-[#087443] hover:bg-[#EAF5EE]"
      }`}
    >
      <MessageCircle size={13} />
      Send wishes
    </a>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function BirthdaysPage() {
  const [members, setMembers] = useState<BirthdayMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [search, setSearch] = useState(() => readParam("q"));
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const value = readParam("month", "All months");
    return monthNames.includes(value) ? value : "All months";
  });
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");

    apiRequest<{ success: boolean; data: BirthdayApiRecord[] }>("/birthdays")
      .then((response) => {
        if (!active) return;
        setMembers(
          (response.data ?? []).map((record) => ({
            id: record.id,
            name: record.fullName,
            role: "Fellowship Member",
            month: record.month,
            day: record.day,
            date: new Intl.DateTimeFormat("en", { month: "long", day: "numeric" }).format(
              new Date(2024, record.month - 1, record.day),
            ),
          })),
        );
      })
      .catch((error: unknown) => {
        console.warn("Unable to load public birthday records.", error);
        if (active) setLoadError("Birthdays are temporarily unavailable. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  // Keep the URL shareable.
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedMonth !== "All months") params.set("month", selectedMonth);
    if (search.trim()) params.set("q", search.trim());
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
  }, [search, selectedMonth]);

  // One calculation drives "today", "up next" and "upcoming", so they can never disagree.
  const withDays = useMemo(
    () => members.map((member) => ({ ...member, days: getDaysUntil(member.month, member.day) })),
    [members],
  );

  const todaysBirthdays = withDays.filter((member) => member.days === 0);
  const upcomingBirthdays = useMemo(
    () => withDays.filter((member) => member.days > 0).sort((a, b) => a.days - b.days),
    [withDays],
  );
  const nextBirthday = upcomingBirthdays[0];
  const upcomingShown = showAllUpcoming
    ? upcomingBirthdays
    : upcomingBirthdays.slice(0, UPCOMING_PREVIEW);

  const thisMonth = new Date().getMonth() + 1;
  const thisMonthName = monthNames[thisMonth];

  const filteredMembers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return members
      .filter((member) => {
        const matchesMonth =
          selectedMonth === "All months" || member.month === monthNames.indexOf(selectedMonth);
        const matchesSearch = !term || member.name.toLowerCase().includes(term);
        return matchesMonth && matchesSearch;
      })
      .sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name));
  }, [members, search, selectedMonth]);

  // Group by month so a long list is easy to scan.
  const grouped = useMemo(() => {
    const map = new Map<number, BirthdayMember[]>();
    for (const member of filteredMembers) {
      map.set(member.month, [...(map.get(member.month) ?? []), member]);
    }
    return Array.from(map.entries());
  }, [filteredMembers]);

  const filtersActive = search.trim() !== "" || selectedMonth !== "All months";

  return (
    <div className="min-h-screen bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="Member Birthdays | JCCF Unioffa"
        description="Celebrate JCCF University of Offa fellowship members and see upcoming birthday celebrations."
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
                Birthdays
              </span>
            </nav>

            <div className="max-w-2xl">
              <SectionLabel light>Celebrating our people</SectionLabel>

              <h1
                className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]`}
              >
                Another year.{" "}
                <span className="italic text-[#F7D94A]">
                  Another reason to celebrate.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
                Every member is part of our story. Join us in celebrating the
                lives, gifts and beautiful journeys of our JCCF family.
              </p>
            </div>
          </div>
        </section>

        <div className="h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />

        {loadError && (
          <div className={`${container} pt-10`}>
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800"
            >
              {loadError}
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="ml-3 font-semibold underline underline-offset-4"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* TODAY + UP NEXT */}
        <section className="pt-12 sm:pt-16">
          <div className={container}>
            <SectionLabel>The celebration starts here</SectionLabel>

            {loading ? (
              <div className="h-32 animate-pulse rounded-2xl bg-[#E4EFE6]" aria-hidden="true" />
            ) : todaysBirthdays.length > 0 ? (
              <div className="grid gap-5 md:grid-cols-2">
                {todaysBirthdays.map((member) => (
                  <article
                    key={member.id}
                    className="relative overflow-hidden rounded-2xl bg-[#063D29] p-7 text-white sm:p-8"
                  >
                    <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full border border-white/10" />

                    <div className="relative flex items-center gap-5">
                      <BirthdayAvatar
                        name={member.name}
                        className="h-20 w-20 rounded-2xl bg-[#F7D94A] text-2xl text-[#063D29]"
                      />
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F7D94A]">
                          <PartyPopper size={14} />
                          Today is your day
                        </p>
                        <h2 className={`${serif} mt-1 text-2xl font-medium leading-tight`}>
                          Happy Birthday, {member.name}!
                        </h2>
                      </div>
                    </div>

                    <p className="relative mt-5 text-sm leading-7 text-white/70">
                      We celebrate you today! May this new chapter bring you joy,
                      grace, wisdom and beautiful testimonies.
                    </p>

                    <div className="relative mt-5">
                      <WishButton name={member.name} light />
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-5 rounded-2xl border border-[#E8ECE8] bg-white p-6 sm:p-7">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF8DB] text-[#9A7410]">
                  <Cake size={24} />
                </div>
                <div>
                  <h2 className={`${serif} text-xl font-medium sm:text-2xl`}>
                    No birthdays listed for today.
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-[#718078]">
                    Every day is worth celebrating. See who is coming up next.
                  </p>
                </div>
              </div>
            )}

            {!loading && nextBirthday && (
              <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-[#EAF4EE] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#087443]">
                    <Gift size={22} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#087443]">Up next</p>
                    <h2 className={`${serif} text-xl font-medium`}>{nextBirthday.name}</h2>
                    <p className="text-sm text-[#718078]">{nextBirthday.date}</p>
                  </div>
                </div>

                <div className="flex items-center gap-6 sm:text-right">
                  <div>
                    <p className={`${serif} text-3xl font-medium leading-none text-[#087443]`}>
                      {nextBirthday.days}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#718078]">
                      {nextBirthday.days === 1 ? "day to go" : "days to go"}
                    </p>
                  </div>
                  <WishButton name={nextBirthday.name} />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* UPCOMING */}
        <section className="py-14 sm:py-20">
          <div className={container}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <SectionLabel>Coming up</SectionLabel>
                <h2 className={`${serif} text-3xl font-medium tracking-tight sm:text-4xl`}>
                  Upcoming birthdays
                </h2>
                <p className="mt-3 text-sm text-[#718078]">
                  The next opportunities to celebrate our fellowship family.
                </p>
              </div>

              {upcomingBirthdays.length > UPCOMING_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setShowAllUpcoming((value) => !value)}
                  aria-expanded={showAllUpcoming}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087443] hover:text-[#E44732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
                >
                  {showAllUpcoming
                    ? "Show fewer"
                    : `Show all ${upcomingBirthdays.length} upcoming`}
                  <ChevronDown
                    size={15}
                    className={`transition-transform ${showAllUpcoming ? "rotate-180" : ""}`}
                  />
                </button>
              )}
            </div>

            {loading ? null : upcomingShown.length > 0 ? (
              <ul className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingShown.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center gap-4 border-t border-[#E8ECE8] py-4"
                  >
                    <BirthdayAvatar name={member.name} className="h-11 w-11 rounded-full text-sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#173A26]">{member.name}</p>
                      <p className="mt-0.5 text-xs text-[#89948C]">{member.date}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FFF8DB] px-2.5 py-1 text-xs font-medium text-[#9A7410]">
                      {daysLabel(member.days)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-8 border-t border-[#E8ECE8] pt-8 text-sm text-[#718078]">
                No upcoming birthdays have been added yet.
              </p>
            )}
          </div>
        </section>

        {/* DIRECTORY */}
        <section className="bg-[#F0F5F0] py-14 sm:py-20">
          <div className={container}>
            <SectionLabel>Our birthday directory</SectionLabel>
            <h2 className={`${serif} text-3xl font-medium tracking-tight sm:text-4xl`}>
              Every member matters.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-[#718078]">
              Find a member's birthday and celebrate them throughout the year.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A5AEA7]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search members"
                  aria-label="Search members"
                  className="w-full rounded-full border border-[#DDE6DF] bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/20"
                />
              </div>

              <div className="relative sm:w-52">
                <select
                  value={selectedMonth}
                  onChange={(event) => setSelectedMonth(event.target.value)}
                  aria-label="Filter by month"
                  className="w-full appearance-none rounded-full border border-[#DDE6DF] bg-white px-4 py-2.5 pr-10 text-sm outline-none transition focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/20"
                >
                  {monthNames.map((month) => (
                    <option key={month} value={month}>
                      {month}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#718078]"
                />
              </div>

              <button
                type="button"
                onClick={() => setSelectedMonth(selectedMonth === thisMonthName ? "All months" : thisMonthName)}
                aria-pressed={selectedMonth === thisMonthName}
                className={`rounded-full border px-4 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
                  selectedMonth === thisMonthName
                    ? "border-[#087443] bg-[#EAF5EE] text-[#087443]"
                    : "border-[#DDE6DF] bg-white text-[#647168] hover:border-[#B7D9C2]"
                }`}
              >
                This month
              </button>
            </div>

            <div className="mt-8" aria-live="polite">
              {loading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <div key={n} className="h-16 animate-pulse rounded-xl bg-[#E4EFE6]" />
                  ))}
                </div>
              ) : grouped.length > 0 ? (
                grouped.map(([month, list]) => (
                  <div key={month} className="mb-8 last:mb-0">
                    <h3 className="mb-3 border-b border-[#DDE6DF] pb-2 text-sm font-semibold text-[#087443]">
                      {monthNames[month]}
                      <span className="ml-2 font-normal text-[#A5AEA7]">{list.length}</span>
                    </h3>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((member) => (
                        <li
                          key={member.id}
                          className="flex items-center gap-4 rounded-xl border border-[#E4EAE4] bg-white p-3.5"
                        >
                          <BirthdayAvatar
                            name={member.name}
                            className="h-11 w-11 rounded-full text-sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#173A26]">
                              {member.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[#89948C]">{member.date}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-[#D8E1D9] bg-white px-6 py-14 text-center">
                  <Users size={28} className="mx-auto mb-4 text-[#A5AEA7]" />
                  <h3 className={`${serif} text-xl font-medium`}>
                    {members.length ? "No members found" : "No birthdays added yet"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#718078]">
                    {members.length
                      ? "Try another name or select a different month."
                      : "Member birthdays will appear here once they are added."}
                  </p>
                  {filtersActive && members.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setSelectedMonth("All months");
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

        {/* CTA */}
        <section className="px-6 py-16 sm:px-8">
          <div className="mx-auto max-w-6xl rounded-2xl bg-[#052F21] px-8 py-12 text-center text-white sm:px-12">
            <p className="text-sm font-medium text-[#F7D94A]">
              One family, many reasons to celebrate
            </p>
            <h2 className={`${serif} mt-3 text-2xl font-medium sm:text-4xl`}>
              Your life is worth celebrating.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-white/70">
              To every member of JCCF University of Offa, may your new chapter
              be filled with God's grace, wisdom and favour.
            </p>

            <a
              href="/"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#063D29] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#052F21]"
            >
              Back to home <ArrowRight size={16} />
            </a>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}