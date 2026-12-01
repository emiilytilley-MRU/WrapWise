"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Logo from "@/components/Logo";

const supabase = createClient();

export default function AppHeader({ email }: { email: string | null }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link href="/" aria-label="WrapWise home page">
          <Logo />
        </Link>
        <nav className="flex items-center gap-4 text-meta sm:gap-6">
          <Link
            href="/people"
            className={`whitespace-nowrap font-medium hover:text-brand ${pathname.startsWith("/people") ? "text-brand" : "text-ink"}`}
          >
            My People
          </Link>
          <Link
            href="/planner"
            className={`whitespace-nowrap font-medium hover:text-brand ${pathname === "/planner" ? "text-brand" : "text-ink"}`}
          >
            <span className="sm:hidden">Planner</span>
            <span className="hidden sm:inline">Budget Planner</span>
          </Link>
          {email && <span className="hidden text-muted sm:inline">{email}</span>}
          <button
            onClick={handleSignOut}
            className="whitespace-nowrap rounded-full border border-line px-3 py-1.5 font-medium hover:border-brand hover:text-brand sm:px-4"
          >
            Log out
          </button>
        </nav>
      </div>
    </header>
  );
}
