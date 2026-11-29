"use client";
import { useActionState } from "react";
import { createReceptionAccount, setReceptionPassword, toggleReceptionAccount, type ReceptionState } from "@/app/actions/admin";

/** Personalbereich: gemeinsames Empfangs-Konto anlegen bzw. verwalten (nur Admins). */
export function ReceptionAccount({ account }: { account: { id: string; email: string | null; active: boolean } | null }) {
  const [created, create, creating] = useActionState<ReceptionState, FormData>(createReceptionAccount, null);
  const [changed, change, changing] = useActionState<ReceptionState, FormData>(setReceptionPassword, null);
  const pw = (
    <>
      <label className="block"><span className="label">Passwort (mind. 10 Zeichen)</span><input name="password" type="password" minLength={10} required autoComplete="new-password" className="input" /></label>
      <label className="block"><span className="label">Passwort wiederholen</span><input name="password2" type="password" minLength={10} required autoComplete="new-password" className="input" /></label>
    </>
  );
  if (!account) {
    return (
      <form action={create} className="grid gap-3 sm:grid-cols-3 sm:items-end">
        <p className="text-sm text-slate-600 sm:col-span-3">
          Ein Login, den alle am Empfang gemeinsam nutzen – mit eigener, schneller Oberfläche für Ankunft, Wartezimmer, Termine und Telefon.
          Kein Zugriff auf medizinische Inhalte, Einstellungen oder Personal. Die E-Mail dient nur als Login-Name (z. B. empfang@eure-praxis.de), es wird keine Mail verschickt.
        </p>
        <label className="block"><span className="label">Login (E-Mail)</span><input name="email" type="email" required className="input" placeholder="empfang@praxis.de" autoComplete="off" /></label>
        {pw}
        {created?.error && <p className="text-sm text-rose-700 sm:col-span-3">{created.error}</p>}
        {created?.ok && <p className="text-sm text-emerald-700 sm:col-span-3">{created.ok}</p>}
        <div className="sm:col-span-3"><button className="btn-primary" disabled={creating}>{creating ? "…" : "Empfangs-Konto anlegen"}</button></div>
      </form>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <p>
        Login: <b className="font-mono">{account.email}</b>{" "}
        {account.active ? <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800">aktiv</span> : <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700">deaktiviert</span>}
      </p>
      <form action={change} className="grid gap-3 sm:grid-cols-3 sm:items-end">
        <input type="hidden" name="staff_id" value={account.id} />
        {pw}
        <div><button className="btn-secondary" disabled={changing}>{changing ? "…" : "Neues Passwort setzen"}</button></div>
        {changed?.error && <p className="text-rose-700 sm:col-span-3">{changed.error}</p>}
        {changed?.ok && <p className="text-emerald-700 sm:col-span-3">{changed.ok}</p>}
      </form>
      <form action={toggleReceptionAccount}>
        <input type="hidden" name="staff_id" value={account.id} />
        <input type="hidden" name="active" value={account.active ? "0" : "1"} />
        <button className="btn-ghost btn-sm">{account.active ? "Konto deaktivieren" : "Konto wieder aktivieren"}</button>
      </form>
      <p className="text-xs text-slate-500">Tipp: Das Passwort ändern, wenn jemand das Team verlässt. Damit werden alle angemeldeten Geräte abgemeldet.</p>
    </div>
  );
}
