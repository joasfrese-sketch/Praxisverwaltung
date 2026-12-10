import { qrSvg } from "@/lib/qr";

/** QR-Code des persönlichen Termin-Links (für Bestätigung, Terminzettel, Scanner am Empfang). */
export async function GET(req: Request, ctx: RouteContext<"/t/[token]/qr">) {
  const { token } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Ungültig", { status: 400 });
  const origin = process.env.APP_URL || new URL(req.url).origin;
  const svg = await qrSvg(`${origin}/t/${token}`);
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" } });
}
