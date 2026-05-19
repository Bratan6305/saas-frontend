"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredPlatformAuth } from "@/shared/api/platformApi";

export default function PlatformRootPage() {
  const router = useRouter();

  useEffect(() => {
    if (getStoredPlatformAuth()) {
      router.replace("/platform/dashboard");
    } else {
      router.replace("/platform/login");
    }
  }, [router]);

  return null;
}
