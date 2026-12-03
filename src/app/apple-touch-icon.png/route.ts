import { seasonalIconRedirect } from "@/lib/brand-season.mjs";

export const dynamic = "force-dynamic";

export function GET() {
  return seasonalIconRedirect("apple-touch-icon.png");
}
