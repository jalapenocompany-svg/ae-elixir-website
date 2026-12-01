import { hasAdminSession, sameAdminOrigin } from "@/lib/admin-session";
import { adsDatabase, adsReply } from "@/lib/ads-server";
import { REFERRALS_ENABLED } from "@/lib/referral-settings";
import { parseReportQuery, reportCsv, type DetailedReport, type ReportView } from "@/lib/referral-report";

export async function GET(request: Request) {
  if (!REFERRALS_ENABLED) return adsReply({ error: "Referrals are disabled." }, 404);
  if (!hasAdminSession(request)) return adsReply({ error: "Admin session expired. Sign out and sign in again." }, 401);
  if (!sameAdminOrigin(request)) return adsReply({ error: "Use the same site to view reports." }, 403);
  let filters: ReturnType<typeof parseReportQuery>;
  try { filters = parseReportQuery(new URL(request.url).searchParams); }
  catch (error) { return adsReply({ error: error instanceof Error ? error.message : "Invalid filters." }, 400); }
  try {
    const rpc = filters.p_view === "payouts"
      ? adsDatabase().rpc("referral_payout_report", {
        p_start: filters.p_start, p_end: filters.p_end, p_referrer: filters.p_referrer,
        p_type: filters.p_type, p_status: filters.p_status, p_page: filters.p_page, p_export: filters.p_export,
      })
      : adsDatabase().rpc("referral_detailed_report", {
        p_start: filters.p_start, p_end: filters.p_end, p_referrer: filters.p_referrer,
        p_status: filters.p_status, p_view: filters.p_view, p_page: filters.p_page, p_export: filters.p_export,
      });
    const { data, error } = await rpc;
    if (error) {
      if (error.code === "P0001") return adsReply({ error: error.message }, 400);
      if (error.code === "PGRST202" || error.code === "42883")
        return adsReply({ error: filters.p_view === "payouts"
          ? "Payout reporting needs SQL migration 011. Existing referral features are still available."
          : "The detailed report needs SQL migration 010. Existing referral features are still available." }, 503);
      throw error;
    }
    const report = data as DetailedReport;
    if (filters.p_export) return new Response(reportCsv(report.rows, filters.p_view as ReportView), { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="referral-' + filters.p_view + '-report.csv"',
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
    return adsReply(report);
  } catch { return adsReply({ error: "Could not load the referral report. Please try again." }, 500); }
}
