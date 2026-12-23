import { NextResponse } from "next/server";
import { requireCall } from "@/lib/auth";
import { answer, Refusal } from "@/lib/http";
import { asCsv, asJson, fileName } from "@/lib/output";

/** GET /api/calls/<id>/export?format=csv|json. A draft says so in the file name, in every row, and has no total. */
export async function GET(request: Request, ctx: RouteContext<"/api/calls/[id]/export">) {
  return answer(async () => {
    const { call } = await requireCall((await ctx.params).id);
    const format = new URL(request.url).searchParams.get("format");
    if (format !== "csv" && format !== "json") throw new Refusal(400, { title: "Check the request", message: "Use format=csv or format=json." });
    const body = format === "csv" ? `\uFEFF${asCsv(call)}` : JSON.stringify(asJson(call), null, 2);
    return new NextResponse(body, { headers: { "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json", "Content-Disposition": `attachment; filename="${fileName(call, format)}"`, "Cache-Control": "private, no-store" } });
  });
}
