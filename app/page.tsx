"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/components/Logo";
import { GiftIcon } from "@/components/GiftCard";

const supabase = createClient();

const STEPS = [
  {
    title: "Add the people you shop for",
    text: "Save their interests, dislikes, age range and budget once. WrapWise remembers them for every occasion.",
  },
  {
    title: "WrapWise plans gift ideas",
    text: "The Profiler turns their interests into specific gift ideas that fit the relationship, the occasion and their age.",
  },
  {
    title: "It searches Canadian stores",
    text: "The Product Scout checks dozens of Canadian shops for real products with real prices, all within your budget.",
  },
  {
    title: "You get picks that make sense",
    text: "The Review Analyst removes anything that doesn't fit, and the Gift Curator picks the best and explains why.",
  },
];

const FEATURES = [
  { title: "Every occasion, organized", text: "Birthdays, Christmas, anniversaries and more, each with its own budget and saved gifts." },
  { title: "Themed gift sets", text: "Gifts that go together for a reason, like a cozy night in or a race day kit." },
  { title: "Saved search history", text: "Come back anytime. Past results load instantly, and new searches skip what you've already seen." },
  { title: "Shop Canadian", text: "Picks from Canadian brands and retailers, from Calgary coffee roasters to Montreal denim." },
];

const STORES = [
  "Phil & Sebastian",
  "Herschel",
  "DAVIDsTEA",
  "Hillberg & Berk",
  "Cheekbone Beauty",
  "Mastermind Toys",
  "Kent of Inglewood",
  "Vessi",
  "SportChek",
  "Indigo",
];

// A sample of what results look like (illustration only)
const SAMPLE = [
  { title: "Team toque", note: "Since Jane plays hockey, she can rep her team at the rink." },
  { title: "Lip gloss trio", note: "A fun mix of shades for her makeup bag." },
  { title: "Running belt", note: "Keeps her phone and keys secure on her morning jogs." },
];

export default function Home() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setLoggedIn(Boolean(data.user)));
  }, []);

  const primaryHref = loggedIn ? "/people" : "/login?mode=signup";
  const primaryLabel = loggedIn ? "Go to My People" : "Start finding gifts";

  return (
    <div className="w-full">
      {/* Top bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-3 text-meta">
          <a href="#how-it-works" className="hidden px-3 py-2 font-medium text-muted hover:text-ink sm:inline">
            How it works
          </a>
          {loggedIn ? (
            <Link href="/people" className="rounded-full bg-brand px-5 py-2 font-medium text-white hover:bg-brand-dark">
              My People
            </Link>
          ) : (
            <>
              <Link href="/login" className="px-3 py-2 font-medium text-ink hover:text-brand">
                Log in
              </Link>
              <Link
                href="/login?mode=signup"
                className="rounded-full bg-brand px-5 py-2 font-medium text-white hover:bg-brand-dark"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-20 pt-10 lg:grid-cols-2">
        <div>
          <p className="inline-block rounded-full bg-accent/10 px-4 py-1.5 text-meta font-medium text-accent">
            AI gift planning for Canadians
          </p>
          <h1 className="mt-5 font-display text-title text-ink sm:text-display">
            Thoughtful gifts for <span className="text-accent">everyone</span> on your list.
          </h1>
          <p className="mt-5 max-w-xl text-body text-muted">
            WrapWise remembers the people you shop for, plans gift ideas from what they love, and finds real products
            from Canadian stores within your budget.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className="rounded-full bg-brand px-7 py-3 text-body font-medium text-white shadow-sm hover:bg-brand-dark"
            >
              {primaryLabel}
            </Link>
            <a
              href="#how-it-works"
              className="rounded-full border-2 border-accent bg-white px-7 py-3 text-body font-medium text-accent hover:bg-accent hover:text-white"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* Sample result card */}
        <div className="relative">
          <div className="absolute -inset-4 -z-10 rotate-2 rounded-3xl bg-cream" />
          <div className="rounded-3xl border border-line bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-meta text-muted">Birthday gifts for</p>
                <p className="font-display text-heading">Jane</p>
              </div>
              <span className="rounded-full bg-brand/10 px-3 py-1 text-meta font-medium text-brand">Friend · $45</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {["hockey", "makeup", "jogging"].map((i) => (
                <span key={i} className="rounded-full bg-cream px-3 py-1 text-meta">
                  {i}
                </span>
              ))}
            </div>
            <p className="mt-6 text-meta font-semibold text-accent">Top picks</p>
            <ul className="mt-3 space-y-3">
              {SAMPLE.map((s) => (
                <li key={s.title} className="flex items-start gap-3 rounded-2xl border border-line p-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cream text-brand">
                    <GiftIcon className="h-6 w-6" />
                  </span>
                  <div className="text-meta">
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-muted">{s.note}</p>
                  </div>
                  <span className="ml-auto text-subheading text-accent">♥</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-center text-meta text-muted">Example results</p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-y border-line bg-white py-20">
        <div className="mx-auto w-full max-w-6xl px-6">
          <h2 className="text-center font-display text-title">How WrapWise <span className="text-accent">works</span></h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-muted">
            Four AI agents work together on every search, so you get a short list of gifts that actually fit.
          </p>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <div key={s.title} className="rounded-2xl border border-line bg-paper p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent font-semibold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-subheading font-semibold">{s.title}</h3>
                <p className="mt-2 text-body text-muted">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <h2 className="font-display text-title">Built for the way you <span className="text-accent">actually</span> shop</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <GiftIcon className="h-6 w-6" />
              </span>
              <div>
                <h3 className="text-subheading font-semibold">{f.title}</h3>
                <p className="mt-1 text-muted">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Stores */}
      <section className="bg-cream/60 py-14">
        <div className="mx-auto w-full max-w-6xl px-6 text-center">
          <p className="text-meta font-semibold uppercase tracking-wide text-accent">Searches stores like</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {STORES.map((s) => (
              <span key={s} className="rounded-full border border-line bg-white px-4 py-2 text-meta font-medium">
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="rounded-3xl bg-brand px-8 py-14 text-center text-white">
          <h2 className="font-display text-title">Make this the year you&apos;re ready early.</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">
            Add your first person in under a minute and get gift ideas you can actually buy.
          </p>
          <Link
            href={primaryHref}
            className="mt-8 inline-block rounded-full bg-accent px-7 py-3 text-body font-medium text-white hover:bg-white hover:text-accent"
          >
            {primaryLabel}
          </Link>
        </div>
      </section>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-meta text-muted">
          <Logo />
          <p>© 2026 WrapWise. Gift ideas from Canadian stores.</p>
        </div>
      </footer>
    </div>
  );
}
