"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";

/** Empfang hat eine Online-Buchung gesehen/geprüft. */
export async function markOnlineReviewed(f: FormData) {
  const { supabase } = await getContext();
  await supabase.from("appointments").update({ online_reviewed_at: new Date().toISOString() }).eq("id", String(f.get("id")));
  revalidatePath("/empfang");
}

/** Schnelle Telefon-Notiz / Rückruf als Aufgabe. */
export async function quickCallback(f: FormData) {
  const { supabase, practice, me } = await getContext();
  const who = String(f.get("who") ?? "").trim();
  const what = String(f.get("what") ?? "").trim();
  if (!who && !what) return;
  const assignee = String(f.get("assignee_id") ?? "") || null;
  await supabase.from("tasks").insert({
    practice_id: practice.id, title: `Rückruf: ${who || "Anrufer"}`.slice(0, 200), description: what || null, assignee_id: assignee, created_by: me.id,
    due_date: new Date().toISOString().slice(0, 10),
  });
  if (assignee && assignee !== me.id)
    await supabase.from("notifications").insert({ practice_id: practice.id, recipient_staff_id: assignee, kind: "aufgabe", title: `Rückruf: ${who || "Anrufer"}`, body: what || null });
  revalidatePath("/", "layout");
}
