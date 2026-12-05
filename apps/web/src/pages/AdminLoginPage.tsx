import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { AlertTriangle, ArrowLeft, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import PageMeta from "../components/PageMeta";

const serif = "font-['Playfair_Display',Georgia,serif]";
const REMEMBER_KEY = "jccf_admin_email";

const inputClass =
  "w-full rounded-xl border bg-white py-3 pl-11 text-sm text-[#17251d] outline-none transition placeholder:text-gray-400 focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/15";

/** Browser storage can be blocked (private mode, strict settings); never let that break sign in. */
function readRememberedEmail() {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeRememberedEmail(email: string | null) {
  try {
    if (email) window.localStorage.setItem(REMEMBER_KEY, email);
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    /* ignore */
  }
}

export default function AdminLoginPage() {
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState(readRememberedEmail);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => readRememberedEmail() !== "");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const from: string = location.state?.from?.pathname || "/admin";
  const sessionExpired = Boolean(location.state?.from);

  // Start on the first empty field.
  useEffect(() => {
    if (loading || user) return;
    (email ? passwordRef : emailRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  if (loading) {
    return (
      <div
        role="status"
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f8f6]"
      >
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#d9e7dc] border-t-[#087443]" />
        <p className="text-sm text-gray-500">Checking your session…</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/admin" replace />;
  }

  function detectCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      const trimmedEmail = email.trim();
      await login(trimmedEmail, password);
      writeRememberedEmail(remember ? trimmedEmail : null);
      navigate(from.startsWith("/admin") && from !== "/admin/login" ? from : "/admin", {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to sign in. Please try again.",
      );
      // Clear the password and put the cursor back so the retry is one step.
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen bg-[#f6f8f6] antialiased">
      <PageMeta
        title="Administrator sign in | JCCF Connect"
        description="Secure administrator sign in for JCCF Connect, University of Offa Chapter."
      />

      {/* Brand panel */}
      <section className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-[#063d29] p-12 text-white lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-28 h-[30rem] w-[30rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-10 h-[22rem] w-[22rem] rounded-full border border-[#F7D94A]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-[#087443] via-[#F7D94A] to-[#E44732]"
        />

        <div className="relative flex items-center gap-3">
          <img src="/images/jccf-logo.png" alt="" className="h-11 w-11 object-contain" />
          <div>
            <p className="font-semibold">JCCF Connect</p>
            <p className="text-xs text-white/60">University of Offa Chapter</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <p className="mb-4 flex items-center gap-3 text-sm font-medium text-[#f7d94a]">
            <span className="h-px w-8 bg-[#f7d94a]" />
            Welcome back
          </p>
          <h1 className={`${serif} text-4xl font-medium leading-[1.15] xl:text-[2.75rem]`}>
            Serving together.{" "}
            <span className="italic text-[#f7d94a]">Building fellowship.</span>
          </h1>
          <p className="mt-5 max-w-sm text-sm leading-7 text-white/70">
            Manage fellowship activities, leadership records and media resources
            from one place.
          </p>
        </div>

        <p className="relative text-xs text-white/50">
          JCCF Connect · University of Offa Chapter
        </p>
      </section>

      {/* Form */}
      <section className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center lg:hidden">
            <img
              src="/images/jccf-logo.png"
              alt="JCCF"
              className="mx-auto h-14 w-14 object-contain"
            />
            <p className="mt-3 font-semibold text-[#063d29]">JCCF Connect</p>
          </div>

          <div className="rounded-2xl border border-[#e6ece7] bg-white p-7 shadow-[0_20px_60px_-35px_rgba(6,61,41,0.3)] sm:p-8">
            <p className="text-sm font-medium text-[#087443]">Administration portal</p>
            <h2 className={`${serif} mt-2 text-2xl font-medium text-[#17251d] sm:text-3xl`}>
              Sign in to your account
            </h2>
            <p className="mt-2 text-sm leading-6 text-gray-500">
              Enter your administrator credentials to continue.
            </p>

            {sessionExpired && !error && (
              <p
                role="status"
                className="mt-5 rounded-xl bg-[#fffbeb] px-4 py-3 text-xs leading-5 text-amber-800"
              >
                Please sign in to continue to the page you were opening.
              </p>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate={false}>
              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    size={17}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    id="admin-email"
                    ref={emailRef}
                    type="email"
                    required
                    autoComplete="username"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    aria-invalid={Boolean(error)}
                    className={`${inputClass} pr-4 ${error ? "border-red-300" : "border-[#e5eae6]"}`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole
                    size={17}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    id="admin-password"
                    ref={passwordRef}
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={detectCapsLock}
                    onKeyUp={detectCapsLock}
                    onBlur={() => setCapsLock(false)}
                    placeholder="Enter your password"
                    aria-invalid={Boolean(error)}
                    aria-describedby={capsLock ? "caps-lock-hint" : undefined}
                    className={`${inputClass} pr-12 ${error ? "border-red-300" : "border-[#e5eae6]"}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition hover:text-[#087443] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443]"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                {capsLock && (
                  <p
                    id="caps-lock-hint"
                    className="mt-2 flex items-center gap-1.5 text-xs text-amber-700"
                  >
                    <AlertTriangle size={13} />
                    Caps Lock is on
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="h-4 w-4 rounded border-[#cfdcd2] accent-[#087443]"
                />
                Remember my email on this device
              </label>

              <div aria-live="assertive">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
                  >
                    {error}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !email.trim() || !password}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087443] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#063d29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-gray-500">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 font-semibold text-[#087443] hover:underline"
            >
              <ArrowLeft size={15} />
              Return to public website
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}