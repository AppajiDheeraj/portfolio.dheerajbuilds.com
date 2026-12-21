import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "404" },
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="status">
      <h1 className="status-code">404</h1>
    </main>
  );
}
