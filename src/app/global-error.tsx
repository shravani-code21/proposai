"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PropOS global]", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily:
            'Manrope, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
          background: "#f5f7fa",
          color: "#0a0a0a",
        }}
      >
        <div style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>Critical error</p>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", margin: "8px 0" }}>
            PropOS couldn&apos;t recover
          </h1>
          <p style={{ fontSize: 15, color: "#6b7280", lineHeight: 1.5 }}>
            Reload the page. If this continues, check the server logs or restart the app.
          </p>
          {error.digest ? (
            <p style={{ fontSize: 12, color: "#9ca3af", fontFamily: "ui-monospace, monospace" }}>
              Ref {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              height: 40,
              padding: "0 16px",
              borderRadius: 10,
              border: "none",
              background: "#2563eb",
              color: "#fff",
              fontWeight: 600,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
