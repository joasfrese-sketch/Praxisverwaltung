"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, ScanLine, X } from "lucide-react";
import { useScanner } from "@/lib/scanner";
import { checkInByScan, type ScanResult } from "@/app/actions/scan";

/** Hört auf jeder Seite auf den USB-Scanner: QR-Code des Termins → automatisch einchecken. */
export function ScanListener() {
  const router = useRouter();
  const [res, setRes] = useState<ScanResult | null>(null);
  const [pending, start] = useTransition();
  useScanner((token) => start(async () => {
    const r = await checkInByScan(token);
    setRes(r);
    router.refresh();
    setTimeout(() => setRes((cur) => (cur === r ? null : cur)), 9000);
  }));
  if (!res && !pending) return null;
  return (
    <div role="status" aria-live="assertive" className="fixed top-16 right-4 z-[70] w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
      {pending && !res ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><ScanLine className="h-5 w-5 animate-pulse text-brand-600" /> Code erkannt – checke ein …</p>
      ) : res && (
        <div className="flex gap-3">
          {res.ok ? <CheckCircle2 className="h-6 w-6 shrink-0 text-st-done" /> : <ScanLine className="h-6 w-6 shrink-0 text-amber-600" />}
          <div className="min-w-0 flex-1 text-sm">
            {res.ok ? (
              <>
                <p className="font-semibold">{res.patient} {res.already ? "ist bereits eingecheckt" : "eingecheckt"}</p>
                <p className="text-slate-600">Termin {res.time} Uhr{res.ticket ? <> · Aufrufnummer <b className="text-slate-900">{res.ticket}</b></> : null}</p>
                {res.card && <p className="mt-1 flex items-center gap-1.5 text-amber-700"><CreditCard className="h-4 w-4" /> Versichertenkarte in diesem Quartal noch vorlegen lassen</p>}
                <Link href={`/termine/${res.id}`} className="mt-1 inline-block text-xs text-brand-700 hover:underline">Termin öffnen</Link>
              </>
            ) : <p className="text-slate-700">{res.message}</p>}
          </div>
          <button type="button" onClick={() => setRes(null)} className="self-start rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Schließen"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
