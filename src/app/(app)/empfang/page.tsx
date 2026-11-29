import { headers } from "next/headers";
import { getContext } from "@/lib/context";
import { loadAppointments, loadRooms, loadStaff } from "@/lib/data";
import { detectDelays } from "@/lib/delays";
import { ACTIVE_STATUSES } from "@/lib/labels";
import { needsCard } from "@/lib/insurance-card";
import { dayRange, fmtDateTime, fmtDay, fmtTime, minutesBetween, today } from "@/lib/time";
import { ReceptionView, type RItem, type ROnline, type RTask } from "@/components/reception/view";
import type { AppointmentWithPatient } from "@/lib/types";

export const metadata = { title: "Empfang" };

const short = (s?: { title: string | null; last_name: string }) => (s ? [s.title, s.last_name].filter(Boolean).join(" ") : "");

export default async function Reception() {
  const { supabase, practice, me } = await getContext();
  const tz = practice.timezone;
  const day = today(tz);
  const now = new Date();
  const { from, to } = dayRange(day, tz);

  const [appts, { staff, byId }, rooms, onlineRes, freedRes, waitRes, tasksRes] = await Promise.all([
    loadAppointments(supabase, practice.id, from, to),
    loadStaff(supabase, practice.id),
    loadRooms(supabase, practice.id),
    supabase.from("appointments").select("id, starts_at, reason, doctor_id, patient_id, patient:patients(first_name, last_name, created_online)")
      .eq("practice_id", practice.id).eq("booked_online", true).is("online_reviewed_at", null).in("status", ["geplant", "bestaetigt"])
      .gte("starts_at", now.toISOString()).order("created_at", { ascending: false }).limit(20),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("practice_id", practice.id).eq("status", "abgesagt").gte("starts_at", now.toISOString()),
    supabase.from("waitlist_entries").select("id", { count: "exact", head: true }).eq("practice_id", practice.id).is("resolved_at", null),
    supabase.from("tasks").select("id, title, description, due_date").eq("practice_id", practice.id).is("done_at", null)
      .or(`assignee_id.eq.${me.id},assignee_id.is.null`).order("created_at", { ascending: false }).limit(15),
  ]);

  const open = appts.filter((a) => ["geplant", "bestaetigt", "eingecheckt", "in_behandlung"].includes(a.status));
  const ids = [...new Set(open.map((a) => a.patient_id))];
  const { data: cardRows } = ids.length
    ? await supabase.from("patients").select("id, insurance_type, card_checked_on").in("id", ids)
    : { data: [] as { id: string; insurance_type: string | null; card_checked_on: string | null }[] };
  const cardMissing = new Set((cardRows ?? []).filter((r) => needsCard(r, day)).map((r) => r.id));
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));

  const item = (a: AppointmentWithPatient): RItem => {
    const d = byId.get(a.doctor_id);
    let info: string | null = null;
    let infoTone: RItem["infoTone"] = "muted";
    if (a.status === "geplant" || a.status === "bestaetigt") {
      const late = minutesBetween(a.starts_at, now);
      if (late >= 1) { info = `fällig seit ${late} min`; infoTone = late >= 15 ? "bad" : "warn"; }
      else if (-late <= 45) info = `in ${-late} min`;
    } else if (a.status === "eingecheckt" && a.checked_in_at) {
      const w = minutesBetween(a.checked_in_at, now);
      info = `wartet ${w} min`; infoTone = w >= 25 ? "bad" : w >= 10 ? "warn" : "muted";
    } else if (a.status === "in_behandlung" && a.actual_start) {
      const run = minutesBetween(a.actual_start, now), plan = minutesBetween(a.starts_at, a.ends_at);
      info = run > plan ? `${run - plan} min über Plan` : `${run} von ${plan} min`; infoTone = run > plan ? "bad" : "muted";
    }
    return {
      id: a.id, patientId: a.patient_id, patient: a.patient ? `${a.patient.last_name}, ${a.patient.first_name}` : "—", time: fmtTime(a.starts_at, tz),
      doctor: short(d), doctorColor: d?.color ?? "#94a3b8", reason: a.reason, ticket: a.ticket_number, info, infoTone,
      room: a.room_id ? roomName.get(a.room_id) ?? null : null, cardMissing: cardMissing.has(a.patient_id), online: a.booked_online,
      selfCheckin: a.self_checked_in, emergency: a.is_emergency,
      overdue: (a.status === "geplant" || a.status === "bestaetigt") && minutesBetween(a.starts_at, now) >= 15,
    };
  };

  const expected = open.filter((a) => a.status === "geplant" || a.status === "bestaetigt").filter((a) => a.location_kind === "praxis").map(item);
  const waiting = open.filter((a) => a.status === "eingecheckt").sort((a, b) => (a.checked_in_at ?? "").localeCompare(b.checked_in_at ?? "")).map(item);
  const active = open.filter((a) => a.status === "in_behandlung").map(item);
  const todayByPatient: Record<string, { id: string; time: string; status: string }> = {};
  for (const a of open) if (!todayByPatient[a.patient_id]) todayByPatient[a.patient_id] = { id: a.id, time: fmtTime(a.starts_at, tz), status: a.status };

  const online: ROnline[] = (onlineRes.data ?? []).map((o) => {
    const p = o.patient as unknown as { first_name: string; last_name: string; created_online: boolean } | null;
    return {
      id: o.id as string, patientId: o.patient_id as string, patient: p ? `${p.last_name}, ${p.first_name}` : "—", newPatient: !!p?.created_online,
      when: fmtDateTime(o.starts_at as string, tz), type: o.reason as string, doctor: short(byId.get(o.doctor_id as string)),
    };
  });
  const tasks: RTask[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id as string, title: t.title as string, description: t.description as string | null,
    due: t.due_date ? (t.due_date === day ? "heute" : (t.due_date as string).split("-").reverse().slice(0, 2).join(".") + ".") : null,
  }));
  const delays = detectDelays(open.filter((a) => ACTIVE_STATUSES.includes(a.status)), now).length;
  const h = await headers();
  const displayUrl = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}/anzeige/${practice.display_token}`;

  return (
    <ReceptionView
      practice={practice.name} dayLabel={fmtDay(day)} expected={expected} waiting={waiting} active={active} online={online}
      freed={freedRes.count ?? 0} waitlist={waitRes.count ?? 0} tasks={tasks} delays={delays} displayUrl={displayUrl} todayByPatient={todayByPatient}
      staffOptions={staff.filter((s) => s.active && s.id !== me.id && s.role !== "empfang").map((s) => ({ id: s.id, name: [s.title, s.first_name, s.last_name].filter(Boolean).join(" ") }))}
    />
  );
}
