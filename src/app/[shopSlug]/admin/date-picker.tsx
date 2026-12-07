"use client";

import { useRouter } from "next/navigation";

export function DatePicker({ value, basePath }: { value: string; basePath: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      aria-label="Go to date"
      value={value}
      onChange={(e) => {
        if (e.target.value) router.push(`${basePath}?date=${e.target.value}`);
      }}
      className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm outline-none focus:border-zinc-900"
    />
  );
}
