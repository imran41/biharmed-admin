"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AdminNavbar() {
  const { data: session } = useSession();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-[#FFFFFF]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/biharmed-logo.png"
            alt="Dizcura"
            className="h-11 w-auto object-contain"
          />
          <span className="rounded bg-[#28328C] px-2 py-0.5 text-[10px] font-semibold text-white">
            ADMIN CONSOLE
          </span>
        </Link>

        <div className="flex items-center gap-3">
          {session?.user ? (
            <>
              <span className="hidden text-xs font-medium text-[#333333] sm:inline">
                {session.user.name} ({session.user.email})
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await signOut({ redirect: false });
                  window.location.href = "/login";
                }}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </>
          ) : (
            <Link href="/login">
              <Button size="sm">Admin Sign In</Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
