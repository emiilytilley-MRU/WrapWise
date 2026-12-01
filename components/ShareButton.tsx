"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Props = {
  personId: string;
  occasion: string | null; // null = every occasion
  label: string;
};

function makeToken() {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
}

// Creates (or reuses) a private read-only link to a person's saved gifts
export default function ShareButton({ personId, occasion, label }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let query = supabase.from("gift_shares").select("token").eq("person_id", personId);
    query = occasion === null ? query.is("occasion", null) : query.eq("occasion", occasion);
    query.limit(1).then(({ data }) => setToken(data?.[0]?.token ?? null));
  }, [personId, occasion]);

  const link = token ? `${window.location.origin}/share/${token}` : "";

  async function createLink() {
    setBusy(true);
    setError("");
    const newToken = makeToken();
    const { error: insertError } = await supabase
      .from("gift_shares")
      .insert({ person_id: personId, occasion, token: newToken });
    setBusy(false);
    if (insertError) setError(insertError.message);
    else setToken(newToken);
  }

  async function stopSharing() {
    if (!token) return;
    setBusy(true);
    const { error: delError } = await supabase.from("gift_shares").delete().eq("token", token);
    setBusy(false);
    if (delError) setError(delError.message);
    else {
      setToken(null);
      setOpen(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="rounded-full border border-brand px-4 py-1.5 text-meta font-medium text-brand hover:bg-brand/5"
      >
        {token ? "Shared ✓" : "Share list"}
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 rounded-2xl border border-line bg-white p-4 text-left shadow-lg">
          <p className="text-body font-semibold">Share {label}</p>
          {token ? (
            <>
              <p className="mt-1 text-meta text-muted">
                Anyone with this link can see these saved gifts. They can&apos;t change anything.
              </p>
              <div className="mt-3 flex gap-2">
                <input readOnly value={link} className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-meta" />
                <button
                  onClick={copy}
                  className="rounded-full bg-brand px-3 py-1.5 text-meta font-medium text-white hover:bg-brand-dark"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-brand px-3 py-1.5 text-meta font-medium text-brand hover:bg-brand/5"
                >
                  Open
                </a>
              </div>
              <button
                onClick={stopSharing}
                disabled={busy}
                className="mt-3 text-meta text-muted hover:text-red-600 disabled:opacity-50"
              >
                Stop sharing
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 text-meta text-muted">
                Create a private link so family or friends can see these gifts and avoid buying the same thing.
              </p>
              <button
                onClick={createLink}
                disabled={busy}
                className="mt-3 rounded-full bg-brand px-4 py-2 text-meta font-medium text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {busy ? "Creating..." : "Create link"}
              </button>
            </>
          )}
          {error && <p className="mt-2 text-meta text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}
