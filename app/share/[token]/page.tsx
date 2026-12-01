"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/components/Logo";
import GiftCard from "@/components/GiftCard";
import EmptyState from "@/components/EmptyState";
import CartLoader from "@/components/CartLoader";
import type { Product } from "@/lib/types";

const supabase = createClient();

type SharedList = {
  name: string;
  label: string | null;
  occasion: string | null;
  gifts: { occasion: string; product: Product; bought: boolean }[];
};

function SharedPage() {
  const { token } = useParams<{ token: string }>();
  const [list, setList] = useState<SharedList | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    supabase.rpc("get_shared_list", { share_token: token }).then(({ data, error }) => {
      if (error || !data) setState("missing");
      else {
        setList(data as SharedList);
        setState("ready");
      }
    });
  }, [token]);

  const occasions = list ? [...new Set(list.gifts.map((g) => g.occasion))] : [];
  const title = list ? list.label ?? `${list.name}'s ${list.occasion ?? "gift"} list` : "";

  return (
    <div className="w-full">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" aria-label="WrapWise home page">
            <Logo />
          </Link>
          <Link
            href="/login?mode=signup"
            className="rounded-full bg-brand px-5 py-2 text-meta font-medium text-white hover:bg-brand-dark"
          >
            Make your own list
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        {state === "loading" && (
          <div className="py-16">
            <CartLoader label="Loading gift list..." />
          </div>
        )}

        {state === "missing" && (
          <EmptyState
            icon="link"
            text="This list isn't available. The link may be wrong, or the owner stopped sharing it."
            action={{ label: "Go to WrapWise", href: "/" }}
          />
        )}

        {state === "ready" && list && (
          <>
            <p className="text-meta font-medium uppercase tracking-wide text-accent">Shared gift list</p>
            <h1 className="mt-2 font-display text-title">{title}</h1>
            <p className="mt-2 text-muted">
              Gift ideas saved on WrapWise. Items marked bought are already taken care of.
            </p>

            {list.gifts.length === 0 && (
              <div className="mt-10">
                <EmptyState icon="gift" text="No gifts have been saved to this list yet. Check back later." />
              </div>
            )}

            {occasions.map((o) => (
              <section key={o} className="mt-10">
                {occasions.length > 1 && <h2 className="font-display text-heading">{o}</h2>}
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {list.gifts
                    .filter((g) => g.occasion === o)
                    .map((g, i) => (
                      <div key={`${g.product.url}-${i}`} className={`relative ${g.bought ? "opacity-60" : ""}`}>
                        {g.bought && (
                          <span className="absolute left-3 top-3 z-10 rounded-full bg-brand px-3 py-1 text-meta font-medium text-white">
                            ✓ Bought
                          </span>
                        )}
                        <GiftCard product={g.product} />
                      </div>
                    ))}
                </div>
              </section>
            ))}

            <div className="mt-16 rounded-3xl bg-brand px-8 py-10 text-center text-white">
              <p className="font-display text-heading">Shopping for someone too?</p>
              <p className="mx-auto mt-2 max-w-lg text-white/80">
                WrapWise remembers the people you shop for and finds gifts from Canadian stores.
              </p>
              <Link
                href="/login?mode=signup"
                className="mt-6 inline-block rounded-full bg-accent px-6 py-3 font-medium text-white hover:bg-white hover:text-accent"
              >
                Start your own list
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<div className="min-h-screen w-full" />}>
      <SharedPage />
    </Suspense>
  );
}
