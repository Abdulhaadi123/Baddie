"use client";

export function PrintButton() {
  return (
    <button type="button" className="adm-btn" data-variant="primary" onClick={() => window.print()}>
      Print this page
    </button>
  );
}
