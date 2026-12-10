"use client";

import { useState } from "react";
import { CARD_TRACK_LABEL, CARD_TRACK_STATUSES, type CardTrackStatus } from "@/lib/library-cards";

// One entry's tracking select on the library cards page. Saves on change; shows the saved state or
// the error inline, and never blocks the rest of the page.
export default function LibraryCardTrack({
  entryKey,
  name,
  initial,
  canEdit,
}: {
  entryKey: string;
  name: string;
  initial: CardTrackStatus;
  canEdit: boolean;
}) {
  const [status, setStatus] = useState<CardTrackStatus>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const id = `track-${entryKey.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;

  if (!canEdit) {
    return <p className="text-xs text-gray-500">Status: {CARD_TRACK_LABEL[status]}</p>;
  }

  const save = async (next: CardTrackStatus) => {
    const prev = status;
    setStatus(next);
    setState("saving");
    try {
      const r = await fetch("/api/admin/library-cards", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: entryKey, status: next }),
      });
      if (!r.ok) throw new Error(String(r.status));
      setState("saved");
    } catch {
      setStatus(prev);
      setState("error");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-xs font-medium text-gray-600">
        Your status for {name}
      </label>
      <select
        id={id}
        value={status}
        onChange={(e) => void save(e.target.value as CardTrackStatus)}
        className="min-h-11 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-600"
      >
        {CARD_TRACK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {CARD_TRACK_LABEL[s]}
          </option>
        ))}
      </select>
      <span className="text-xs text-gray-500" role="status">
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Could not save. Try again." : ""}
      </span>
    </div>
  );
}
