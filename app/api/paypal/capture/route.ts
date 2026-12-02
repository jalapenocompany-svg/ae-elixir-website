import { paypalDatabase, paypalRequest } from "@/lib/paypal-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { internalOrderId, paypalOrderId } = await request.json();
    if (typeof internalOrderId !== "string" || !/^[0-9a-f-]{36}$/i.test(internalOrderId) || typeof paypalOrderId !== "string" || !/^[A-Z0-9-]{10,80}$/i.test(paypalOrderId)) return Response.json({ error: "Invalid PayPal order." }, { status: 400 });
    const db = paypalDatabase();
    const { data: order, error } = await db.from("orders").select("id,total,payment_method,payment_status").eq("id", internalOrderId).single();
    if (error || !order || order.payment_method !== "paypal_sandbox") return Response.json({ error: "Order could not be verified." }, { status: 400 });
    if (String(order.payment_status || "pending").toLowerCase() === "paid") return Response.json({ ok: true, alreadyCaptured: true });
    const details = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, "GET");
    const unit = details.purchase_units?.find((entry: any) => entry.custom_id === internalOrderId);
    if (details.status !== "APPROVED" || !unit || Number(unit.amount?.value) !== Number(order.total)) return Response.json({ error: "PayPal approval does not match this order." }, { status: 400 });
    const captured = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, "POST", {});
    const capture = captured.purchase_units?.flatMap((entry: any) => entry.payments?.captures || []).find((entry: any) => entry.status === "COMPLETED");
    if (captured.status !== "COMPLETED" || !capture || Number(capture.amount?.value) !== Number(order.total) || capture.amount?.currency_code !== "USD") return Response.json({ error: "PayPal did not confirm a matching completed payment." }, { status: 402 });
    const { error: updateError } = await db.from("orders").update({ payment_status: "paid" }).eq("id", internalOrderId).eq("payment_status", "pending");
    if (updateError) throw new Error("Payment was captured but the order could not be updated. Contact support before retrying.");
    return Response.json({ ok: true, captureId: capture.id }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("PayPal sandbox capture error:", error);
    return Response.json({ error: "Could not confirm PayPal sandbox payment." }, { status: 500 });
  }
}
