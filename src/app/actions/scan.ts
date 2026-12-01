"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";
import { needsCard } from "@/lib/insurance-card";
import { fmtDate, fmtTime, today, toZoned } from "@/lib/time";

export type ScanResult =
  | { ok: true; already: boolean; patient: string; ticket: number | null; time: string; card: boolean; id: string }
  | { ok: false; message: string };

/** Empfang/Praxis: QR-Code des Termins gescannt → sofort einchecken. */
export async function checkInByScan(token: string): Promise<ScanResult> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { ok: false, message: "Unbekannter Code." };
  const { supabase, practice } = await getContext();
  const tz = practice.timezone;
  const { data: a } = await supabase.from("appointments")
    .select("id, status, starts_at, location_kind, ticket_number, patient:patients(id, first_name, last_name, insurance_type, card_checked_on)")
    .eq("practice_id", practice.id).eq("public_token", token).maybeSingle();
  if (!a) return { ok: false, message: "Zu diesem Code gibt es keinen Termin in dieser Praxis." };
  const p = a.patient as unknown as { first_name: string; last_name: string; insurance_type: string | null; card_checked_on: string | null } | null;
  const name = p ? `${p.last_name}, ${p.first_name}` : "Patient";
  const day = today(tz);
  if (toZoned(a.starts_at, tz).date !== day) return { ok: false, message: `${name}: Der Termin ist am ${fmtDate(a.starts_at, tz)} um ${fmtTime(a.starts_at, tz)} Uhr – nicht heute.` };
  if (a.status === "abgesagt" || a.status === "nicht_erschienen" || a.status === "abgeschlossen") return { ok: false, message: `${name}: Der Termin ist bereits ${a.status === "abgeschlossen" ? "abgeschlossen" : a.status === "abgesagt" ? "abgesagt" : "als „nicht erschienen“ markiert"}.` };
  const card = p ? needsCard(p, day) : false;
  const time = fmtTime(a.starts_at, tz);
  if (a.status === "eingecheckt" || a.status === "in_behandlung") {
    return { ok: true, already: true, patient: name, ticket: a.ticket_number, time, card, id: a.id };
  }
  const { data: upd, error } = await supabase.from("appointments").update({ status: "eingecheckt" }).eq("id", a.id).select("ticket_number").single();
  if (error) return { ok: false, message: error.message };
  revalidatePath("/", "layout");
  return { ok: true, already: false, patient: name, ticket: upd?.ticket_number ?? null, time, card, id: a.id };
}
