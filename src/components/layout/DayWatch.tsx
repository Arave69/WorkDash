"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { todayKL } from "@/lib/dates";

/** Reloads the data of a page left open overnight when the owner comes back to it. `day` is the day it was rendered. */
export function DayWatch({ day }: { day: string }) {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && todayKL() !== day) router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [day, router]);
  return null;
}
