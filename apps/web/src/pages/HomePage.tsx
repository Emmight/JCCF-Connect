import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Heart,
  Mail,
  MapPin,
  Music2,
  Phone,
  Sparkles,
  Users,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SiteBanner from "../components/SiteBanner";
import PageMeta from "../components/PageMeta";
import { apiRequest } from "../api/client";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type ProgrammeRecord = {
  id: number;
  title: string;
  category: string;
  description: string | null;
  startDate: string;
};
type AdministrationRecord = { name: string; description: string | null };
type AnnouncementRecord = {
  id: number;
  title: string;
  summary: string | null;
  publishedAt: string | null;
};

/* -------------------------------------------------------------------------- */
/*  EDIT ME: fellowship details                                                */
/*  Anything left empty ("") is simply hidden on the page, so you never        */
/*  show wrong information. Fill these in when they are confirmed.             */
/* -------------------------------------------------------------------------- */

const contactInfo = {
  venue: "University of Offa campus, Offa, Kwara State",
  email: "",
  phone: "",
};

const weeklyRhythm = [
  {
    icon: BookOpen,
    title: "Bible study",
    cadence: "Every week",
    time: "", // e.g. "Tuesdays, 5:00 PM"
    description:
      "An open, discussion-led study of the Scriptures where every question is welcome and every voice is heard.",
  },
  {
    icon: Music2,
    title: "Worship and prayer",
    cadence: "Every week",
    time: "", // e.g. "Fridays, 5:30 PM"
    description:
      "A gathering to worship together, pray for one another and for our campus, and be refreshed in God's presence.",
  },
  {
    icon: Users,
    title: "Fellowship and outreach",
    cadence: "Through the semester",
    time: "",
    description:
      "Retreats, socials, evangelism and service projects that turn Sunday-to-Sunday faith into everyday friendship.",
  },
];

/* -------------------------------------------------------------------------- */
/*  Static content                                                             */
/* -------------------------------------------------------------------------- */

const serif = "font-['Playfair_Display',Georgia,serif]";

const iconByCategory: Record<string, typeof BookOpen> = {
  bible_study: BookOpen,
  worship: Music2,
  prayer: Heart,
  fellowship: Users,
  outreach: Sparkles,
  conference: CalendarDays,
  seminar: CalendarDays,
  other: Users,
};

const labelByCategory: Record<string, string> = {
  bible_study: "Bible study",
  worship: "Worship",
  prayer: "Prayer",
  fellowship: "Fellowship",
  outreach: "Outreach",
  conference: "Conference",
  seminar: "Seminar",
  other: "Programme",
};

const pillars = [
  {
    icon: BookOpen,
    title: "Rooted in the Word",
    text: "Scripture shapes how we think, decide and live.",
  },
  {
    icon: Users,
    title: "One family in fellowship",
    text: "Friendships that stay with you long after graduation.",
  },
  {
    icon: Sparkles,
    title: "Living with purpose",
    text: "Using our gifts to serve the campus and beyond.",
  },
];

const joinSteps = [
  {
    title: "Come as you are",
    text: "Join any gathering. You do not need an invitation, a church background or any preparation.",
  },
  {
    title: "Meet the family",
    text: "Introduce yourself, share a meal or a conversation, and find where you naturally fit.",
  },
  {
    title: "Grow and serve",
    text: "Join a study, a prayer group or a service unit, and begin using your gifts for others.",
  },
];

const faqs = [
  {
    q: "Who can join JCCF?",
    a: "Every student of the University of Offa is welcome, whatever your level, course or church background. If you want to grow in Christ and be part of a community, there is a place for you.",
  },
  {
    q: "Do I have to belong to a particular denomination?",
    a: "No. JCCF is a joint fellowship. Students from different Christian traditions worship, study and serve together as one body.",
  },
  {
    q: "I am new to faith. Will I feel out of place?",
    a: "Not at all. Our gatherings are made for people at every stage of the journey, including those who are still asking questions.",
  },
  {
    q: "How do I find out what is happening and when?",
    a: "Upcoming programmes and fellowship announcements are published on this website. Check the Programmes and Announcements pages for the latest.",
  },
  {
    q: "Can I serve or take part in leadership?",
    a: "Yes. Fellowship life depends on members who give their time and gifts. Explore the leadership page to see how the fellowship is organised, and speak to any executive member about serving.",
  },
];

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function formatDate(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function dateParts(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    day: date.toLocaleDateString("en-NG", { day: "numeric" }),
    month: date.toLocaleDateString("en-NG", { month: "short" }),
    weekday: date.toLocaleDateString("en-NG", { weekday: "long" }),
  };
}

/** Small section heading: a short accent rule + a quiet sentence-case label. */
function SectionLabel({
  children,
  light = false,
}: {
  children: React.ReactNode;
  light?: boolean;
}) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span
        className={`h-px w-8 ${light ? "bg-[#F7D94A]" : "bg-[#16834B]"}`}
      />
      <span
        className={`text-[13px] font-medium tracking-wide ${light ? "text-[#F7D94A]" : "text-[#16834B]"}`}
      >
        {children}
      </span>
    </div>
  );
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7D94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#063D29]";

const container = "mx-auto max-w-6xl px-6 sm:px-8";

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

function HomePage() {
  const [programmes, setProgrammes] = useState<ProgrammeRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [currentAdministration, setCurrentAdministration] =
    useState<AdministrationRecord | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ data: ProgrammeRecord[] }>("/programmes?period=upcoming").catch(
        () => ({ data: [] as ProgrammeRecord[] }),
      ),
      apiRequest<{ data: AnnouncementRecord[] }>("/announcements").catch(() => ({
        data: [] as AnnouncementRecord[],
      })),
      apiRequest<{ data: AdministrationRecord }>("/administrations/current").catch(
        () => ({ data: null }),
      ),
    ]).then(([programmeResponse, announcementResponse, administrationResponse]) => {
      if (!active) return;
      setProgrammes(programmeResponse.data ?? []);
      setAnnouncements(announcementResponse.data ?? []);
      setCurrentAdministration(administrationResponse.data);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const administrationName = currentAdministration?.name;

  return (
    <main className="min-h-screen overflow-x-clip bg-[#FAFBF9] text-[#17251D] antialiased">
      <PageMeta
        title="JCCF Connect | University of Offa Chapter"
        description="Discover Joint Christian Campus Fellowship at the University of Offa: our community, programmes, leadership and fellowship updates."
      />

      <SiteBanner />
      <Navbar />

      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative isolate overflow-hidden bg-[#063D29]">
        <div
          className="absolute inset-0 -z-20 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=2200&q=85')",
          }}
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042D20]/95 via-[#06442D]/88 to-[#06442D]/55" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#042D20]/70 to-transparent" />

        <div
          className={`${container} grid items-center gap-12 pb-14 pt-20 lg:min-h-[600px] lg:grid-cols-[1.25fr_0.75fr] lg:pb-16 lg:pt-24`}
        >
          <div className="max-w-2xl motion-safe:animate-[fadeUp_0.8s_ease-out_both]">
            <p className="mb-6 flex items-center gap-2 text-sm font-medium text-white/80">
              <Sparkles size={14} className="text-[#F7D94A]" />
              Joint Christian Campus Fellowship
            </p>

            <h1
              className={`${serif} text-4xl font-medium leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]`}
            >
              Raising a generation{" "}
              <span className="italic text-[#F7D94A]">rooted in Christ.</span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-7 text-white/75">
              A family of believers at the University of Offa, growing in faith,
              building lasting friendships and making a difference for Christ on
              campus and beyond.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#about"
                className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#173A26] transition hover:bg-white ${focusRing}`}
              >
                Discover JCCF <ArrowRight size={16} />
              </a>
              <a
                href="#programmes"
                className={`inline-flex items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10 ${focusRing}`}
              >
                See what is coming up
              </a>
            </div>
          </div>

          <div className="hidden justify-center lg:flex">
            <div className="relative flex h-72 w-72 items-center justify-center rounded-full border border-white/15 p-9">
              <div className="absolute inset-3 rounded-full border border-[#F7D94A]/25" />
              <img
                src="/images/jccf-logo.png"
                alt="JCCF University of Offa official emblem"
                className="relative z-10 h-full w-full object-contain drop-shadow-xl"
              />
            </div>
          </div>
        </div>

        {/* Quiet fact strip */}
        <div className="border-t border-white/10 bg-[#042D20]/40 backdrop-blur-sm">
          <dl
            className={`${container} grid gap-x-10 gap-y-3 py-5 text-sm sm:grid-cols-3`}
          >
            <div className="flex items-baseline gap-3">
              <dt className="text-white/50">Chapter</dt>
              <dd className="font-medium text-white">University of Offa</dd>
            </div>
            <div className="flex items-baseline gap-3">
              <dt className="text-white/50">Administration</dt>
              <dd className="font-medium text-[#F7D94A]">
                {administrationName ?? "Not currently published"}
              </dd>
            </div>
            <div className="flex items-baseline gap-3">
              <dt className="text-white/50">Open to</dt>
              <dd className="font-medium text-white">Every UNIOFFA student</dd>
            </div>
          </dl>
        </div>

        <div className="h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]" />
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* About (with pillars)                                                */}
      {/* ------------------------------------------------------------------ */}
      <section id="about" className="scroll-mt-24 py-20 lg:py-24">
        <div
          className={`${container} grid items-center gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20`}
        >
          <div className="relative">
            <div className="overflow-hidden rounded-2xl">
              <img
                src="https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1100&q=85"
                alt="Young people spending time together"
                loading="lazy"
                className="h-[380px] w-full object-cover lg:h-[460px]"
              />
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-t from-[#063D29]/30 to-transparent" />
            </div>
            <div className="absolute -bottom-5 right-4 rounded-xl bg-white px-5 py-4 shadow-lg shadow-[#063D29]/10 sm:-right-5">
              <p className={`${serif} text-xl italic text-[#087443]`}>
                One family.
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                United by faith, strengthened by fellowship.
              </p>
            </div>
          </div>

          <div>
            <SectionLabel>Who we are</SectionLabel>

            <h2
              className={`${serif} text-3xl font-medium leading-tight tracking-tight text-[#173A26] sm:text-4xl`}
            >
              More than a fellowship.{" "}
              <span className="italic text-[#16834B]">We are family.</span>
            </h2>

            <p className="mt-5 max-w-lg leading-7 text-slate-600">
              The Joint Christian Campus Fellowship, University of Offa Chapter,
              is a community of students united by a shared faith in Jesus
              Christ. We are committed to spiritual growth, genuine Christian
              fellowship and making Christ known across our campus.
            </p>
            <p className="mt-3 max-w-lg leading-7 text-slate-600">
              Through the Word, worship, prayer, service and honest
              relationships, we encourage one another to live out our faith with
              purpose, in lecture halls, hostels and everywhere in between.
            </p>

            <ul className="mt-8 max-w-lg divide-y divide-[#E8EDE8] border-y border-[#E8EDE8]">
              {pillars.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-4 py-4">
                    <Icon size={18} className="mt-1 shrink-0 text-[#087443]" />
                    <p className="text-sm leading-6 text-slate-500">
                      <span className="font-semibold text-[#173A26]">
                        {item.title}.
                      </span>{" "}
                      {item.text}
                    </p>
                  </li>
                );
              })}
            </ul>

            <a
              href="/about"
              className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#087443] transition hover:text-[#E44732]"
            >
              Read our full story <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Weekly rhythm                                                       */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="rhythm"
        className="scroll-mt-24 border-y border-[#E8EDE8] bg-white py-20 lg:py-24"
      >
        <div className={container}>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <div>
              <SectionLabel>The rhythm of fellowship life</SectionLabel>
              <h2
                className={`${serif} text-3xl font-medium leading-tight tracking-tight text-[#173A26] sm:text-4xl`}
              >
                What a week with JCCF looks like.
              </h2>
              <p className="mt-4 max-w-sm leading-7 text-slate-500">
                Three simple habits keep our community healthy: studying the
                Word, gathering to worship and pray, and doing life together.
              </p>
            </div>

            <ul className="divide-y divide-[#E8EDE8] border-y border-[#E8EDE8]">
              {weeklyRhythm.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.title}
                    className="grid gap-3 py-6 sm:grid-cols-[auto_1fr_auto] sm:items-start sm:gap-6"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#063D29] text-[#F7D94A]">
                      <Icon size={18} />
                    </span>
                    <div>
                      <h3 className="font-semibold text-[#173A26]">
                        {item.title}
                      </h3>
                      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
                        {item.description}
                      </p>
                    </div>
                    <p className="text-sm font-medium text-[#087443] sm:pt-1 sm:text-right">
                      {item.time || item.cadence}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Programmes + announcements                                          */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="programmes"
        className="scroll-mt-24 py-20 lg:py-24"
      >
        <div className={container}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <SectionLabel>Life at JCCF</SectionLabel>
              <h2
                className={`${serif} text-3xl font-medium tracking-tight text-[#173A26] sm:text-4xl`}
              >
                Growing together.
              </h2>
              <p className="mt-3 max-w-md leading-7 text-slate-500">
                Our next gatherings, from Bible studies to conferences. Come to
                one, bring a friend.
              </p>
            </div>

            <a
              href="/programmes"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#087443] transition hover:text-[#E44732]"
            >
              All programmes <ArrowUpRight size={16} />
            </a>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
            {/* Programmes: editorial rows */}
            <div>
              {!loaded ? (
                <div className="space-y-px" aria-hidden="true">
                  {[0, 1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-24 animate-pulse border-t border-[#E8EDE8] bg-white/60"
                    />
                  ))}
                </div>
              ) : programmes.length ? (
                <ul className="divide-y divide-[#E8EDE8] border-y border-[#E8EDE8]">
                  {programmes.slice(0, 3).map((programme) => {
                    const Icon = iconByCategory[programme.category] ?? Users;
                    const parts = dateParts(programme.startDate);
                    return (
                      <li
                        key={programme.id}
                        className="grid grid-cols-[3.5rem_1fr] gap-5 py-6 sm:grid-cols-[4rem_1fr_auto]"
                      >
                        <div className="text-center">
                          <p
                            className={`${serif} text-3xl font-medium leading-none text-[#173A26]`}
                          >
                            {parts?.day ?? "·"}
                          </p>
                          <p className="mt-1 text-xs font-medium text-[#E44732]">
                            {parts?.month ?? ""}
                          </p>
                        </div>
                        <div>
                          <h3 className="font-semibold text-[#173A26]">
                            {programme.title}
                          </h3>
                          <p className="mt-1 text-sm leading-6 text-slate-500">
                            {programme.description ||
                              "More details will be shared closer to the date."}
                          </p>
                          <p className="mt-2 text-xs text-slate-400">
                            {formatDate(programme.startDate)}
                          </p>
                        </div>
                        <span className="col-start-2 inline-flex w-fit items-center gap-1.5 self-start rounded-full bg-[#EAF5EE] px-3 py-1 text-xs font-medium text-[#087443] sm:col-start-auto">
                          <Icon size={13} />
                          {labelByCategory[programme.category] ?? "Programme"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="border-y border-[#E8EDE8] py-8 text-sm leading-7 text-slate-500">
                  No upcoming programmes have been published yet. Check back
                  soon, or see the announcements for the latest news.
                </p>
              )}
            </div>

            {/* Announcements */}
            <aside className="self-start rounded-2xl bg-[#063D29] p-7 text-white">
              <h3 className="text-lg font-semibold">Fellowship announcements</h3>

              {announcements.length ? (
                <ul className="mt-5 divide-y divide-white/10">
                  {announcements.slice(0, 3).map((item) => (
                    <li key={item.id} className="py-4 first:pt-0">
                      <p className="text-sm font-semibold">{item.title}</p>
                      {item.summary && (
                        <p className="mt-1 line-clamp-2 text-sm leading-6 text-white/65">
                          {item.summary}
                        </p>
                      )}
                      {item.publishedAt && (
                        <p className="mt-1 text-xs text-[#F7D94A]/80">
                          {formatDate(item.publishedAt)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-5 text-sm leading-7 text-white/65">
                  No announcements have been published yet.
                </p>
              )}

              <a
                href="/announcements"
                className={`mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#F7D94A] ${focusRing}`}
              >
                View announcements <ArrowRight size={15} />
              </a>
            </aside>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Leadership + current administration (merged)                        */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="leadership"
        className="relative scroll-mt-24 overflow-hidden bg-[#063D29] py-20 text-white lg:py-24"
      >
        <div className="absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full border border-white/10" />
        <div className="absolute -right-16 -top-16 h-[300px] w-[300px] rounded-full border border-[#F7D94A]/15" />

        <div
          className={`${container} relative grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20`}
        >
          <div>
            <SectionLabel light>The current administration</SectionLabel>

            <h2
              className={`${serif} text-3xl font-medium leading-tight sm:text-4xl lg:text-5xl`}
            >
              A season of{" "}
              <span className="italic text-[#F7D94A]">
                {administrationName ?? "service."}
              </span>
            </h2>

            <p className="mt-5 max-w-lg leading-7 text-white/70">
              {currentAdministration?.description ??
                "Details about the current JCCF UNIOFFA administration will appear here once they are confirmed."}
            </p>
            <p className="mt-3 max-w-lg text-sm leading-7 text-white/55">
              Behind every thriving fellowship is a team committed to serving
              God and supporting the community.{" "}
              {administrationName
                ? `Get to know the people serving in the ${administrationName} administration.`
                : "Meet the people serving the fellowship and explore past administrations."}
            </p>

            <a
              href="/leadership"
              className={`mt-8 inline-flex items-center gap-2 rounded-full border border-[#F7D94A]/60 px-6 py-3 text-sm font-semibold text-[#F7D94A] transition hover:bg-[#F7D94A] hover:text-[#173A26] ${focusRing}`}
            >
              Meet the leadership <ArrowRight size={16} />
            </a>
          </div>

          <div className="relative overflow-hidden rounded-2xl">
            <img
              src="https://images.unsplash.com/photo-1529390079861-591de354faf5?auto=format&fit=crop&w=1100&q=85"
              alt="A group of young people together"
              loading="lazy"
              className="h-[340px] w-full object-cover opacity-80 lg:h-[400px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#063D29] via-[#063D29]/20 to-transparent" />
            <div className="absolute bottom-0 left-0 p-7">
              <p className="text-sm font-medium text-[#F7D94A]">
                {administrationName ?? "JCCF Leadership"}
              </p>
              <h3 className={`${serif} mt-1 text-2xl font-medium text-white`}>
                One vision. One family.
              </h3>
              <p className="mt-1 text-sm text-white/65">
                Serving, leading and growing together.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Scripture band                                                      */}
      {/* ------------------------------------------------------------------ */}
      <section className="bg-[#EAF5EE] px-6 py-14 sm:px-8">
        <figure className="mx-auto max-w-2xl text-center">
          <blockquote
            className={`${serif} text-2xl font-normal italic leading-snug text-[#173A26] sm:text-3xl`}
          >
            “That they all may be one.”
          </blockquote>
          <figcaption className="mt-3 text-sm font-medium text-[#087443]">
            John 17:21
          </figcaption>
        </figure>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* How to join + FAQ                                                   */}
      {/* ------------------------------------------------------------------ */}
      <section id="join" className="scroll-mt-24 py-20 lg:py-24">
        <div className={`${container} grid gap-14 lg:grid-cols-2 lg:gap-20`}>
          <div>
            <SectionLabel>New here?</SectionLabel>
            <h2
              className={`${serif} text-3xl font-medium leading-tight tracking-tight text-[#173A26] sm:text-4xl`}
            >
              Getting started is simple.
            </h2>
            <p className="mt-4 max-w-md leading-7 text-slate-600">
              There is no application and no entry requirement. If you are a
              student of the University of Offa, you already belong in the room.
            </p>

            <ol className="mt-8 max-w-md space-y-6 border-l border-[#CFE3D5] pl-6">
              {joinSteps.map((step) => (
                <li key={step.title} className="relative">
                  <span className="absolute -left-[29px] top-2 h-2 w-2 rounded-full bg-[#E44732] ring-4 ring-[#FAFBF9]" />
                  <h3 className="font-semibold text-[#173A26]">{step.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div id="faq" className="scroll-mt-24">
            <SectionLabel>Questions</SectionLabel>
            <h2
              className={`${serif} text-3xl font-medium tracking-tight text-[#173A26] sm:text-4xl`}
            >
              Things people often ask.
            </h2>

            <div className="mt-8 divide-y divide-[#E8EDE8] border-y border-[#E8EDE8]">
              {faqs.map((item) => (
                <details key={item.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-[#173A26] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <ChevronDown
                      size={18}
                      className="shrink-0 text-[#087443] transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-3 pr-8 text-sm leading-7 text-slate-600">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Contact + call to action                                            */}
      {/* ------------------------------------------------------------------ */}
      <section id="contact" className="scroll-mt-24 px-6 pb-20 sm:px-8">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl bg-[#063D29] px-8 py-14 text-white sm:px-12">
          <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />

          <div className="relative grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <SectionLabel light>You belong here</SectionLabel>
              <h2
                className={`${serif} max-w-xl text-3xl font-medium leading-tight tracking-tight sm:text-4xl`}
              >
                Your faith journey was never meant to be{" "}
                <span className="italic text-[#F7D94A]">walked alone.</span>
              </h2>
              <p className="mt-4 max-w-md leading-7 text-white/70">
                Come grow, serve, worship and build meaningful relationships with
                the JCCF UNIOFFA family.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a
                  href="/programmes"
                  className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#F7D94A] px-6 py-3 text-sm font-semibold text-[#173A26] transition hover:bg-white ${focusRing}`}
                >
                  Find a gathering <ArrowRight size={16} />
                </a>
                <a
                  href="/about"
                  className={`inline-flex items-center justify-center rounded-full border border-white/35 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10 ${focusRing}`}
                >
                  Learn about us
                </a>
              </div>
            </div>

            <div className="border-white/15 lg:border-l lg:pl-10">
              <h3 className="font-semibold text-[#F7D94A]">Find us</h3>
              <ul className="mt-5 space-y-4 text-sm">
                {contactInfo.venue && (
                  <li className="flex items-start gap-3 text-white/80">
                    <MapPin size={17} className="mt-0.5 shrink-0 text-[#F7D94A]" />
                    {contactInfo.venue}
                  </li>
                )}
                {contactInfo.email && (
                  <li className="flex items-start gap-3">
                    <Mail size={17} className="mt-0.5 shrink-0 text-[#F7D94A]" />
                    <a
                      href={`mailto:${contactInfo.email}`}
                      className="text-white/80 underline-offset-4 hover:underline"
                    >
                      {contactInfo.email}
                    </a>
                  </li>
                )}
                {contactInfo.phone && (
                  <li className="flex items-start gap-3">
                    <Phone size={17} className="mt-0.5 shrink-0 text-[#F7D94A]" />
                    <a
                      href={`tel:${contactInfo.phone.replace(/\s+/g, "")}`}
                      className="text-white/80 underline-offset-4 hover:underline"
                    >
                      {contactInfo.phone}
                    </a>
                  </li>
                )}
              </ul>
              <p className="mt-6 text-xs leading-6 text-white/50">
                Programme dates and announcements are always posted on this
                website first.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}

export default HomePage;