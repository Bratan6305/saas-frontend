"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  getStoredPlatformAuth,
  subscribePlatformAuthChanges,
} from "@/shared/api/platformApi";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Setup and login pages are public — no token required
  const isPublicPage =
    pathname === "/platform/login" || pathname === "/platform/setup";

  // Public pages render immediately; protected pages wait for auth check.
  const [ready, setReady] = useState(isPublicPage);

  // Auth check on mount and whenever the route changes
  useEffect(() => {
    if (isPublicPage) {
      setReady(true);
      return;
    }
    const auth = getStoredPlatformAuth();
    if (!auth) {
      router.replace("/platform/login");
      return;
    }
    setReady(true);
  }, [isPublicPage, router]);

  // Cross-tab + same-tab logout sync — only on protected pages
  useEffect(() => {
    if (isPublicPage) return;
    return subscribePlatformAuthChanges((auth) => {
      if (!auth) router.replace("/platform/login");
    });
  }, [isPublicPage, router]);

  if (!ready) return <div className="min-h-screen bg-[#0f0f0f]" />;

  return <>{children}</>;
}
