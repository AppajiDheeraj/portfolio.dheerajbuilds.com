import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main className="relative isolate grid flex-1 place-items-center overflow-hidden bg-[#faf8f4] px-6 py-16 font-sans text-stone-950 dark:bg-stone-950 dark:text-stone-50">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-size-[64px_64px] bg-center opacity-[0.07]"
      />
      <div className="w-full max-w-xl border border-stone-300 bg-[#faf8f4] px-6 py-10 sm:p-12 dark:border-stone-700 dark:bg-stone-950">
        <p className="font-mono text-sm font-semibold tracking-widest text-amber-800 dark:text-amber-300">
          404
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">
          Page not found.
        </h1>
        <p className="mt-4 max-w-sm leading-relaxed text-stone-600 dark:text-stone-300">
          This page may have moved, or the link may be out of date.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex min-h-11 items-center gap-3 rounded-full bg-stone-950 px-5 text-sm font-medium text-white hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-300"
        >
          <span aria-hidden="true">←</span>
          Back to portfolio
        </Link>
      </div>
    </main>
  );
}
