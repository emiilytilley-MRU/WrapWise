"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Person = {
  id: string;
  name: string;
  relationship: string;
  occasion: string | null;
  budget: number | null;
  interests: string | null;
  dislikes: string | null;
};

const RELATIONSHIPS = ["Partner", "Family", "Friend", "Coworker", "Other"];

export default function PeoplePage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("Friend");
  const [occasion, setOccasion] = useState("");
  const [budget, setBudget] = useState("");
  const [interests, setInterests] = useState("");
  const [dislikes, setDislikes] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) router.push("/login");
      else {
        setEmail(data.user.email ?? "");
        loadPeople();
      }
    });
  }, [router]);

  async function loadPeople() {
    const { data, error } = await supabase
      .from("people")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    else setPeople(data ?? []);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Please enter a name.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("people").insert({
      name: name.trim(),
      relationship,
      occasion: occasion.trim() || null,
      budget: budget ? Number(budget) : null,
      interests: interests.trim() || null,
      dislikes: dislikes.trim() || null,
    });
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    setName("");
    setRelationship("Friend");
    setOccasion("");
    setBudget("");
    setInterests("");
    setDislikes("");
    loadPeople();
  }

  async function handleDelete(id: string) {
    const { error } = await supabase.from("people").delete().eq("id", id);
    if (error) setError(error.message);
    else loadPeople();
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  if (email === null) return <p className="p-6">Loading...</p>;

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My People</h1>
        <button className="rounded border px-4 py-2" onClick={handleSignOut}>
          Log out
        </button>
      </div>
      <p className="text-sm text-gray-600">Logged in as {email}</p>

      <form onSubmit={handleAdd} className="space-y-3 rounded border p-4">
        <h2 className="text-lg font-semibold">Add a person</h2>

        <label className="block">
          Name
          <input
            className="mt-1 w-full rounded border p-2"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="block">
          Relationship
          <select
            className="mt-1 w-full rounded border p-2"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
          >
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          Occasion (e.g. Birthday, Christmas)
          <input
            className="mt-1 w-full rounded border p-2"
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
          />
        </label>

        <label className="block">
          Budget ($)
          <input
            type="number"
            min="0"
            className="mt-1 w-full rounded border p-2"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>

        <label className="block">
          Interests (separate with commas)
          <input
            className="mt-1 w-full rounded border p-2"
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
          />
        </label>

        <label className="block">
          Dislikes (optional)
          <input
            className="mt-1 w-full rounded border p-2"
            value={dislikes}
            onChange={(e) => setDislikes(e.target.value)}
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save person"}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Saved people</h2>
        {people.length === 0 && (
          <p className="text-sm text-gray-600">No one saved yet.</p>
        )}
        {people.map((p) => (
          <div key={p.id} className="rounded border p-4">
            <div className="flex items-center justify-between">
              <p className="font-semibold">
                {p.name} <span className="font-normal text-gray-600">· {p.relationship}</span>
              </p>
              <button
                className="text-sm text-red-600"
                onClick={() => handleDelete(p.id)}
              >
                Delete
              </button>
            </div>
            {p.occasion && <p className="text-sm">Occasion: {p.occasion}</p>}
            {p.budget !== null && <p className="text-sm">Budget: ${p.budget}</p>}
            {p.interests && <p className="text-sm">Interests: {p.interests}</p>}
            {p.dislikes && <p className="text-sm">Dislikes: {p.dislikes}</p>}
          </div>
        ))}
      </section>
    </main>
  );
}