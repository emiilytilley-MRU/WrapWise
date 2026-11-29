"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import PersonForm, { toPersonRow, type PersonValues } from "@/components/PersonForm";
import type { Person } from "@/lib/types";

const supabase = createClient();

export default function PeoplePage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        router.push("/login");
        return;
      }
      setEmail(data.user.email ?? "");
      supabase
        .from("people")
        .select("*")
        .order("created_at", { ascending: false })
        .then(({ data: rows, error }) => {
          if (error) setError(error.message);
          else setPeople(rows ?? []);
          setLoaded(true);
        });
    });
  }, [router]);

  async function handleAdd(values: PersonValues) {
    setError("");
    setSaving(true);
    const { data, error } = await supabase.from("people").insert(toPersonRow(values)).select().single();
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push(`/people/${data.id}`);
  }

  return (
    <>
      <AppHeader email={email} />
      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-title text-ink">My People</h1>
            <p className="mt-2 text-muted">Save the people you shop for, then find gifts for every occasion.</p>
          </div>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark"
            >
              + Add person
            </button>
          )}
        </div>

        {showForm && (
          <div className="mt-8">
            <PersonForm
              title="Add a person"
              submitLabel="Save and find gifts"
              saving={saving}
              error={error}
              onSubmit={handleAdd}
              onCancel={() => setShowForm(false)}
            />
          </div>
        )}

        {!showForm && error && <p className="mt-6 text-meta text-red-600">{error}</p>}

        {loaded && people.length === 0 && !showForm && (
          <div className="mt-10 rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <p className="text-subheading font-semibold">No one saved yet</p>
            <p className="mt-1 text-muted">Add someone you shop for to start finding gifts.</p>
          </div>
        )}

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <Link
              key={p.id}
              href={`/people/${p.id}`}
              className="group rounded-2xl border border-line border-t-4 border-t-accent bg-white p-6 shadow-sm transition hover:border-brand hover:border-t-accent hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-subheading font-semibold group-hover:text-brand">{p.name}</h2>
                <span className="rounded-full bg-brand/10 px-3 py-1 text-meta font-medium text-brand">
                  {p.relationship}
                </span>
              </div>
              <p className="mt-3 text-meta text-muted">
                {[p.age_range, p.budget !== null ? `Budget up to $${p.budget}` : null].filter(Boolean).join(" · ")}
              </p>
              {p.interests && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.interests
                    .split(",")
                    .map((i) => i.trim())
                    .filter(Boolean)
                    .slice(0, 4)
                    .map((i) => (
                      <span key={i} className="rounded-full bg-cream px-3 py-1 text-meta text-ink">
                        {i}
                      </span>
                    ))}
                </div>
              )}
              <p className="mt-5 text-meta font-medium text-accent">View gifts →</p>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
