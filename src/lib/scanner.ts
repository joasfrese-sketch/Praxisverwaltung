"use client";
import { useEffect, useRef } from "react";

/**
 * Termin-Code aus einem Scan lesen. Der QR-Code enthält den Termin-Link „…/t/<uuid>“.
 * Wir werten nur Hex-Zeichen aus: So stört es nicht, wenn der Scanner mit falschem
 * Tastaturlayout „/“ oder „-“ anders tippt (deutsch/englisch).
 */
export function parseScan(raw: string): string | null {
  const hex = raw.toLowerCase().replace(/[^0-9a-f]/g, "");
  if (hex.length < 32) return null;
  const h = hex.slice(-32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Erkennt einen USB-Scanner (arbeitet wie eine Tastatur): viele Zeichen in sehr kurzer Folge, dann Enter.
 * Menschliches Tippen wird ignoriert. Was der Scanner in ein gerade fokussiertes Feld getippt hat, wird wieder entfernt.
 */
export function useScanner(onScan: (token: string) => void, enabled = true) {
  const cb = useRef(onScan);
  useEffect(() => { cb.current = onScan; }, [onScan]);
  useEffect(() => {
    if (!enabled) return;
    let buf = "";
    let last = 0;
    let fast = 0;
    const onKey = (e: KeyboardEvent) => {
      const now = performance.now();
      if (now - last > 60) { buf = ""; fast = 0; }
      if (now - last < 35) fast++;
      last = now;
      if (e.key === "Enter" || e.key === "Tab") {
        const token = buf.length >= 32 && fast >= 25 ? parseScan(buf) : null;
        if (token) {
          e.preventDefault();
          e.stopPropagation();
          const el = document.activeElement;
          if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.endsWith(buf)) {
            setNativeValue(el, el.value.slice(0, -buf.length));
          }
          cb.current(token);
        }
        buf = ""; fast = 0;
        return;
      }
      if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled]);
}
