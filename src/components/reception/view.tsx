import Link from "next/link";
import { CalendarPlus, CalendarX2, CreditCard, Globe, Hourglass, ListTodo, MonitorPlay, PhoneCall, TriangleAlert, UserPlus } from "lucide-react";
import { setStatus } from "@/app/actions/appointments";
import { markCardChecked } from "@/app/actions/patients";
import { toggleTask } from "@/app/actions/organisation";
import { markOnlineReviewed, quickCallback } from "@/app/actions/reception";
import { SubmitButton } from "@/components/submit-button";
import { Clock, QuickFind } from "@/app/(app)/empfang/widgets";

export interface RItem {
  id: string; patientId: string; patient: string; time: string; doctor: string; doctorColor: string; reason: string;
  ticket: number | null; info: string | null; infoTone: "muted" | "warn" | "bad"; room: string | null;
  cardMissing: boolean; online: boolean; selfCheckin: boolean; emergency: boolean; overdue: boolean;
}
export interface ROnline { id: string; patient: string; when: string; type: string; doctor: string; newPatient: boolean; patientId: string }
export interface RTask { id: string; title: string; description: string | null; due: string | null }

const TONE = { muted: "text-slate-500", warn: "text-amber-700", bad: "text-warn font-semibold" };
const BACK = "/empfang";

function Hidden({ id, status }: { id: string; status: string }) {
  return <><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><input type="hidden" name="back" value={BACK} /></>;
}

function Panel({ title, count, color, children, hint }: { title: string; count?: number; color: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-white" aria-label={title}>
      <header className="flex items-baseline gap-2 rounded-t-xl border-t-4 px-4 pt-2.5 pb-2" style={{ borderTopColor: color }}>
        <h2 className="text-lg font-semibold">{title}</h2>
        {count !== undefined && <span className="text-lg font-semibold tabular-nums" style={{ color }}>{count}</span>}
        {hint && <span className="ml-auto text-xs text-slate-500">{hint}</span>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">{children}</div>
    </section>
  );
}

function Badges({ a }: { a: RItem }) {
  return (
    <span className="flex flex-wrap gap-1 text-xs">
      {a.emergency && <span className="rounded bg-rose-100 px-1.5 font-medium text-rose-800">Akut</span>}
      {a.cardMissing && <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 font-medium text-amber-900"><CreditCard className="h-3 w-3" />Karte fehlt</span>}
      {a.online && <span className="inline-flex items-center gap-1 rounded bg-violet-100 px-1.5 font-medium text-violet-800"><Globe className="h-3 w-3" />online</span>}
      {a.selfCheckin && <span className="rounded bg-sky-100 px-1.5 font-medium text-sky-800">selbst angemeldet</span>}
    </span>
  );
}

function CardButton({ a }: { a: RItem }) {
  if (!a.cardMissing) return null;
  return (
    <form action={markCardChecked}>
      <input type="hidden" name="patient_id" value={a.patientId} />
      <SubmitButton className="btn border border-amber-300 bg-amber-50 px-2.5 text-amber-900 hover:bg-amber-100"><CreditCard className="h-4 w-4" /> Karte ✓</SubmitButton>
    </form>
  );
}

/** Oberfläche des gemeinsamen Empfangs-Kontos: alles für Ankunft, Wartezimmer, Telefon und Online-Buchungen auf einen Blick. */
export function ReceptionView({ practice, dayLabel, expected, waiting, active, online, freed, waitlist, tasks, staffOptions, displayUrl, delays, todayByPatient }: {
  practice: string; dayLabel: string; expected: RItem[]; waiting: RItem[]; active: RItem[]; online: ROnline[]; freed: number; waitlist: number;
  tasks: RTask[]; staffOptions: { id: string; name: string }[]; displayUrl: string; delays: number;
  todayByPatient: Record<string, { id: string; time: string; status: string }>;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-semibold">Empfang</h1>
          <p className="text-sm text-slate-500">{practice} · {dayLabel}</p>
        </div>
        <Clock />
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href="/termine/neu" className="btn-primary h-11 px-4 text-base"><CalendarPlus className="h-5 w-5" /> Termin</Link>
          <Link href="/patienten/neu" className="btn-secondary h-11 px-4 text-base"><UserPlus className="h-5 w-5" /> Neuer Patient</Link>
          <a href={displayUrl} target="_blank" rel="noreferrer" className="btn-secondary h-11 px-4 text-base"><MonitorPlay className="h-5 w-5" /> Aufruf-Bildschirm</a>
        </div>
      </div>

      <QuickFind todayByPatient={todayByPatient} />

      {(delays > 0 || freed > 0) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {delays > 0 && <Link href="/stoerungen" className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950"><TriangleAlert className="h-4 w-4" /> {delays} Verzögerung{delays > 1 ? "en" : ""} – Patienten informieren</Link>}
          {freed > 0 && <Link href="/stoerungen#slots" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2"><CalendarX2 className="h-4 w-4 text-warn" /> {freed} frei gewordene Termine{waitlist ? ` · ${waitlist} auf der Warteliste` : ""}</Link>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 xl:h-[calc(100dvh-16.5rem)] xl:min-h-[30rem] xl:grid-cols-[1.15fr_1fr_0.9fr]">
        <Panel title="Ankunft" count={expected.length} color="var(--color-st-expected)" hint="heute erwartet, nach Uhrzeit">
          {expected.length === 0 ? <p className="py-8 text-center text-slate-500">Niemand mehr erwartet.</p> : (
            <ul className="divide-y divide-slate-100">
              {expected.map((a) => (
                <li key={a.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-2 ${a.overdue ? "bg-rose-50/60" : ""}`}>
                  <span className="w-12 text-lg font-semibold tabular-nums">{a.time}</span>
                  <Link href={`/termine/${a.id}`} className="min-w-40 flex-1">
                    <span className="block font-semibold">{a.patient}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: a.doctorColor }} />{a.doctor}</span>
                      {a.info && <span className={TONE[a.infoTone]}>{a.info}</span>}
                    </span>
                    <Badges a={a} />
                  </Link>
                  <div className="flex gap-1.5">
                    <form action={setStatus}><Hidden id={a.id} status="eingecheckt" /><SubmitButton className="btn h-10 bg-st-waiting-d px-4 text-base text-white hover:brightness-95">Check-in</SubmitButton></form>
                    <CardButton a={a} />
                    {a.overdue && (
                      <form action={setStatus}><Hidden id={a.id} status="nicht_erschienen" /><SubmitButton variant="ghost" className="btn h-10 border border-slate-300 bg-white px-2.5 text-slate-600" confirm={`${a.patient} als „nicht erschienen“ markieren?`}>nicht da</SubmitButton></form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="grid min-h-0 gap-4 xl:grid-rows-[1.4fr_1fr]">
          <Panel title="Wartezimmer" count={waiting.length} color="var(--color-st-waiting)" hint="der Reihe nach">
            {waiting.length === 0 ? <p className="py-6 text-center text-slate-500">Das Wartezimmer ist leer.</p> : (
              <ul className="divide-y divide-slate-100">
                {waiting.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-2 py-2">
                    <span className="w-12 text-center text-2xl font-bold tabular-nums text-st-waiting-d">{a.ticket ?? "–"}</span>
                    <Link href={`/termine/${a.id}`} className="min-w-36 flex-1">
                      <span className="block font-semibold">{a.patient}</span>
                      <span className="text-xs text-slate-500">{a.time} · {a.doctor}{a.info && <> · <span className={TONE[a.infoTone]}>{a.info}</span></>}</span>
                      <Badges a={a} />
                    </Link>
                    <CardButton a={a} />
                    <form action={setStatus}><Hidden id={a.id} status="in_behandlung" /><SubmitButton className="btn h-10 bg-st-active-d px-4 text-base text-white hover:brightness-95">Aufrufen</SubmitButton></form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="In Behandlung" count={active.length} color="var(--color-st-active)">
            {active.length === 0 ? <p className="py-4 text-center text-slate-500">Niemand in Behandlung.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {active.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
                    <span className="font-semibold">{a.room ?? "–"}</span>
                    <span className="min-w-32 flex-1">{a.patient} <span className="text-slate-500">· {a.doctor}</span></span>
                    {a.info && <span className={`text-xs ${TONE[a.infoTone]}`}>{a.info}</span>}
                    <form action={setStatus}><Hidden id={a.id} status="abgeschlossen" /><SubmitButton size="sm" variant="secondary">Fertig</SubmitButton></form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="grid min-h-0 gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1 xl:grid-rows-[auto_1fr]">
          <section className="rounded-xl border border-slate-200 bg-white p-3" aria-label="Telefon-Notiz">
            <h2 className="mb-2 flex items-center gap-2 font-semibold"><PhoneCall className="h-4 w-4 text-brand-700" /> Rückruf / Telefon-Notiz</h2>
            <form action={quickCallback} className="grid gap-2">
              <input name="who" className="input" placeholder="Wer? (Name, Telefonnummer)" />
              <input name="what" className="input" placeholder="Worum geht es?" />
              <div className="flex gap-2">
                <select name="assignee_id" className="input min-w-0 flex-1" defaultValue="" aria-label="Für wen">
                  <option value="">für den Empfang</option>
                  {staffOptions.map((s) => <option key={s.id} value={s.id}>für {s.name}</option>)}
                </select>
                <SubmitButton>Notieren</SubmitButton>
              </div>
            </form>
          </section>
          <Panel title="Zu erledigen" color="var(--color-brand-500)">
            {online.length > 0 && (
              <div className="mb-2">
                <h3 className="flex items-center gap-1.5 px-2 pt-1 text-sm font-semibold text-violet-800"><Globe className="h-4 w-4" /> Neue Online-Buchungen ({online.length})</h3>
                <ul className="divide-y divide-slate-100 text-sm">
                  {online.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
                      <Link href={`/termine/${o.id}`} className="min-w-36 flex-1">
                        <b>{o.patient}</b>{o.newPatient && <span className="ml-1 rounded bg-brand-100 px-1 text-xs text-brand-800">neuer Patient</span>}
                        <span className="block text-xs text-slate-500">{o.when} · {o.type} · {o.doctor}</span>
                      </Link>
                      <form action={markOnlineReviewed}><input type="hidden" name="id" value={o.id} /><SubmitButton size="sm" variant="secondary">Geprüft ✓</SubmitButton></form>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <h3 className="flex items-center gap-1.5 px-2 pt-1 text-sm font-semibold"><ListTodo className="h-4 w-4" /> Aufgaben &amp; Rückrufe ({tasks.length})</h3>
            {tasks.length === 0 ? <p className="px-2 py-3 text-sm text-slate-500">Nichts offen.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-2 px-2 py-1.5">
                    <form action={toggleTask}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="done" value="1" />
                      <SubmitButton size="sm" variant="ghost" className="btn h-6 w-6 border border-slate-300 p-0" ><span className="sr-only">erledigt</span></SubmitButton>
                    </form>
                    <span className="min-w-0 flex-1"><span className="font-medium">{t.title}</span>{t.description && <span className="block text-xs text-slate-500">{t.description}</span>}</span>
                    {t.due && <span className="text-xs text-slate-500">{t.due}</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2 px-2 pt-2 text-sm">
              <Link href="/warteliste" className="inline-flex items-center gap-1 text-brand-700 hover:underline"><Hourglass className="h-4 w-4" /> Warteliste{waitlist ? ` (${waitlist})` : ""}</Link>
              <Link href="/aufgaben" className="inline-flex items-center gap-1 text-brand-700 hover:underline"><ListTodo className="h-4 w-4" /> Alle Aufgaben</Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
