import Link from "next/link";
import { AlarmClock, CalendarCheck, CalendarX2, Check, ListTodo, type LucideIcon } from "lucide-react";
import { DelayCard } from "@/components/delay-card";
import type { DelaySuggestion } from "@/lib/delays";
import type { Staff } from "@/lib/types";

function Chip({ icon: Icon, children, href, tone = "slate" }: { icon: LucideIcon; children: React.ReactNode; href: string; tone?: "slate" | "amber" | "rose" }) {
  const dot = { slate: "text-slate-400", amber: "text-amber-600", rose: "text-rose-600" }[tone];
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50">
      <Icon className={`h-4 w-4 ${dot}`} />{children}
    </Link>
  );
}

/** Eine einzige Stelle für alles, was jetzt Aufmerksamkeit braucht. Leer = alles im Plan. */
export function Attention({ delays, staffById, tz, absent, freed, waitlist, overdueTasks, absenceRequests = 0 }: {
  delays: DelaySuggestion[];
  staffById: Map<string, Staff>;
  tz: string;
  absent: { name: string; count: number }[];
  freed: number;
  waitlist: number;
  overdueTasks: number;
  absenceRequests?: number;
}) {
  const nothing = !delays.length && !absent.length && !freed && !overdueTasks && !absenceRequests;
  if (nothing) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Check className="h-4 w-4 text-st-done" /> Alles im Plan. Keine Verzögerung, kein Ausfall, keine überfälligen Aufgaben.
      </p>
    );
  }
  const chips = absent.length > 0 || freed > 0 || absenceRequests > 0 || overdueTasks > 0;
  return (
    <section aria-label="Handlungsbedarf" className="space-y-2">
      {delays.length > 0 && (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {delays.map((d) => <DelayCard key={d.doctorId} d={d} doctor={staffById.get(d.doctorId)} tz={tz} />)}
        </div>
      )}
      {chips && (
        <div className="flex flex-wrap gap-2">
          {absent.map((a) => (
            <Chip key={a.name} icon={AlarmClock} href="/stoerungen" tone="rose"><b className="font-medium">{a.name}</b> fehlt heute · {a.count} {a.count === 1 ? "Termin" : "Termine"} ohne Vertretung</Chip>
          ))}
          {freed > 0 && (
            <Chip icon={CalendarX2} href="/stoerungen#slots" tone="amber">{freed} frei {freed === 1 ? "gewordener Termin" : "gewordene Termine"}{waitlist > 0 ? ` · ${waitlist} auf der Warteliste` : ""}</Chip>
          )}
          {absenceRequests > 0 && (
            <Chip icon={CalendarCheck} href="/stoerungen">{absenceRequests} {absenceRequests === 1 ? "Abwesenheitsantrag" : "Abwesenheitsanträge"} prüfen</Chip>
          )}
          {overdueTasks > 0 && (
            <Chip icon={ListTodo} href="/aufgaben" tone="amber">{overdueTasks} {overdueTasks === 1 ? "Aufgabe" : "Aufgaben"} überfällig</Chip>
          )}
        </div>
      )}
    </section>
  );
}
