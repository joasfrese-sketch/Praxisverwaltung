"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarPlus, Search, UserRound } from "lucide-react";
import { searchPatients, type PatientHit } from "@/app/actions/search";
import { setStatus } from "@/app/actions/appointments";
import { SubmitButton } from "@/components/submit-button";

const subscribe = (cb: () => void) => { const t = setInterval(cb, 15_000); return () => clearInterval(t); };

export function Clock() {
  const now = useSyncExternalStore(subscribe, () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }), () => "");
  return <span className="text-3xl font-semibold tabular-nums text-slate-800">{now}</span>;
}

/** Patient am Telefon oder Tresen: Name/Geburtsdatum tippen → Termin, Stammdaten oder sofort Check-in. */
export function QuickFind({ todayByPatient }: { todayByPatient: Record<string, { id: string; time: string; status: string }> }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[]>([]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(async () => setHits(q.trim().length >= 2 ? await searchPatients(q).catch(() => []) : []), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); input.current?.focus(); input.current?.select(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="relative">
      <label className="flex items-center gap-2 rounded-xl border-2 border-brand-300 bg-white px-3 py-2 focus-within:border-brand-600">
        <Search className="h-5 w-5 text-brand-700" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient suchen: Name, Geburtsdatum (TT.MM.JJJJ) oder Telefon"
          className="min-w-0 flex-1 bg-transparent py-1 text-lg outline-none" aria-label="Patient suchen" autoComplete="off" />
        <kbd className="kbd hidden sm:inline">F2</kbd>
      </label>
      {q.trim().length >= 2 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          {hits.map((p) => {
            const appt = todayByPatient[p.id];
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <UserRound className="h-4 w-4 text-slate-400" />
                <span className="min-w-40 flex-1">
                  <b>{p.last_name}, {p.first_name}</b>
                  <span className="text-sm text-slate-500"> {p.birth_date?.split("-").reverse().join(".")} {p.phone && `· ${p.phone}`}</span>
                  {appt && <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-xs font-medium text-brand-800">heute {appt.time}</span>}
                </span>
                {appt && (appt.status === "geplant" || appt.status === "bestaetigt") && (
                  <form action={setStatus}>
                    <input type="hidden" name="id" value={appt.id} /><input type="hidden" name="status" value="eingecheckt" /><input type="hidden" name="back" value="/empfang" />
                    <SubmitButton size="sm" className="bg-st-waiting-d text-white">Check-in</SubmitButton>
                  </form>
                )}
                <Link href={`/termine/neu?patient=${p.id}`} className="btn-primary btn-sm"><CalendarPlus className="h-4 w-4" /> Termin</Link>
                <Link href={`/patienten/${p.id}`} className="btn-secondary btn-sm">Stammdaten</Link>
              </li>
            );
          })}
          {!hits.length && (
            <li className="px-3 py-3 text-sm text-slate-600">Kein Treffer. <Link href="/patienten/neu" className="font-medium text-brand-700 underline">Neuen Patienten anlegen</Link></li>
          )}
        </ul>
      )}
    </div>
  );
}
