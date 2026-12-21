"use client"; // Error boundaries must be Client Components.

export default function Error() {
  return (
    <main className="status">
      <title>500</title>
      <meta name="robots" content="noindex" />
      <h1 className="status-code">500</h1>
    </main>
  );
}
