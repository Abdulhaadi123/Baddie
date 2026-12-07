"use client";

/** Last resort: the root layout itself failed, so this page brings its own <html> and plain styles. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f8f5ef", color: "#110e0c", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "2rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", margin: 0 }}>Something went wrong</h1>
          <p style={{ margin: "1rem 0 2rem", opacity: 0.7 }}>The page could not load. Please try again.</p>
          <button type="button" onClick={reset} style={{ height: "3rem", padding: "0 1.75rem", borderRadius: 999, border: 0, background: "#110e0c", color: "#f8f5ef", fontSize: "1rem", cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
