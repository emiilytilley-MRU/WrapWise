"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/components/Logo";

const supabase = createClient();

export default function AppHeader({ email }: { email: string | null }) {
  const router = useRouter();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/people" aria-label="WrapWise home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-6 text-meta">
          <Link href="/people" className="font-medium text-ink hover:text-brand">
            My People
          </Link>
          {email && <span className="hidden text-muted sm:inline">{email}</span>}
          <button
            onClick={handleSignOut}
            className="rounded-full border border-line px-4 py-1.5 font-medium hover:border-brand hover:text-brand"
          >
            Log out
          </button>
        </nav>
      </div>
    </header>
  );
}
