import { ROOM_CAPABILITIES } from "@/lib/labels";

export interface RoomState {
  id: string;
  name: string;
  capabilities: string[];
  busy: { patient: string; doctor: string; since: string; color: string } | null;
  next: string | null;
}

/** Zustandsanzeige der Räume: frei / belegt (belegt = dort läuft gerade eine Behandlung). */
export function RoomStatus({ rooms }: { rooms: RoomState[] }) {
  if (!rooms.length) return null;
  const free = rooms.filter((r) => !r.busy).length;
  return (
    <section aria-label="Räume" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
      <span className="text-xs font-medium text-slate-500">Räume <span className="font-normal">· {free} frei</span></span>
      {rooms.map((r) => (
        <span key={r.id} className="inline-flex items-center gap-1.5 text-slate-700"
          title={`${r.capabilities.map((c) => ROOM_CAPABILITIES[c] ?? c).join(", ")}${r.busy ? ` – ${r.busy.doctor}, ${r.busy.patient}, seit ${r.busy.since}` : r.next ? ` – nächster Termin ${r.next}` : ""}`}>
          <span className={`h-2 w-2 rounded-full ${r.busy ? "bg-st-active" : "bg-slate-300"}`} aria-hidden />
          <span className={r.busy ? "font-medium" : "text-slate-500"}>{r.name}</span>
          {r.busy && <span className="text-xs text-slate-500">· {r.busy.doctor}</span>}
          <span className="sr-only">{r.busy ? "belegt" : "frei"}</span>
        </span>
      ))}
    </section>
  );
}
