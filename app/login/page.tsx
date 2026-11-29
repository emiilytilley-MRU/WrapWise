"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/components/Logo";

const supabase = createClient();

const POINTS = [
  "Save the people you shop for, with their interests and budgets",
  "Get personalized gift ideas for every occasion",
  "Shop real products from Canadian stores",
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup">(params.get("mode") === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Already logged in? Go straight to My People
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) router.push("/people");
    });
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    if (mode === "signup" && password.length < 6) {
      setMessage("Your password needs at least 6 characters.");
      return;
    }
    setLoading(true);
    const { error } =
      mode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setMessage(error.message);
    else router.push("/people");
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-ink outline-none focus:border-brand";

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-2">
      {/* Brand panel */}
      <div className="hidden flex-col justify-between bg-brand p-12 text-white lg:flex">
        <Link href="/" aria-label="WrapWise home">
          <Logo light />
        </Link>
        <div>
          <h1 className="font-display text-title">Gift shopping, <span className="text-cream">sorted.</span></h1>
          <ul className="mt-8 space-y-4 text-body text-white/90">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-meta">
                  ✓
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-meta text-white/60">© 2026 WrapWise</p>
      </div>

      {/* Form */}
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <Link href="/" className="mb-8 lg:hidden" aria-label="WrapWise home">
          <Logo />
        </Link>

        <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-sm">
          <div className="grid grid-cols-2 rounded-full bg-paper p-1 text-meta font-medium">
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setMessage("");
                }}
                className={`rounded-full py-2 transition ${mode === m ? "bg-white text-accent shadow-sm" : "text-muted"}`}
              >
                {m === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>

          <h2 className="mt-6 font-display text-heading">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-1 text-muted">
            {mode === "login" ? "Log in to see your people and saved gifts." : "Start planning gifts in under a minute."}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-meta font-medium">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block text-meta font-medium">
              Password
              <input
                type="password"
                required
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "signup" ? "At least 6 characters" : ""}
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            {message && <p className="text-meta text-red-600">{message}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-brand py-3 font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {loading ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
            </button>
          </form>
        </div>

        <Link href="/" className="mt-6 text-meta text-muted hover:text-brand">
          ← Back to home
        </Link>
      </div>
    </div>
  );
}

// Suspense lets the page read ?mode=signup from the URL safely
export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen w-full" />}>
      <LoginForm />
    </Suspense>
  );
}
