"use client";
import { Printer } from "lucide-react";

export function PrintButton({ label = "Drucken", className = "btn-secondary btn-sm" }: { label?: string; className?: string }) {
  return <button type="button" className={`${className} print:hidden`} onClick={() => window.print()}><Printer className="h-4 w-4" /> {label}</button>;
}
