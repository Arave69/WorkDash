"use client";
import { useCountUp } from "@/lib/useCountUp";

/** Decorative animated number; real value must be exposed elsewhere (progressbar / sr-only). */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const v = useCountUp(value);
  return (
    <span aria-hidden="true">
      {v}
      {suffix}
    </span>
  );
}
