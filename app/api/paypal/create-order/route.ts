import { paypalDatabase, paypalRequest } from "@/lib/paypal-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { internalOrderId } = await request.json();
    if (typeof internalOrderId !== "string" || !/^[0-9a-f-]{36}$/i.test(internalOrderId)) return Response.json({ error: "Invalid order." }, { status: 400 });
    const db = paypalDatabase();
    const { data: order, error } = await db.from("orders").select("id,total,payment_method,payment_status").eq("id", internalOrderId).single();
    if (error || !order || order.payment_method !== "paypal_sandbox" || String(order.payment_status || "pending").toLowerCase() !== "pending") return Response.json({ error: "This order is not eligible for PayPal sandbox checkout." }, { status: 400 });
    const amount = Number(order.total);
    if (!Number.isFinite(amount) || amount <= 0) return Response.json({ error: "Invalid order total." }, { status: 400 });
    const result = await paypalRequest("/v2/checkout/orders", "POST", {
      intent: "CAPTURE",
      purchase_units: [{ reference_id: order.id, custom_id: order.id, amount: { currency_code: "USD", value: amount.toFixed(2) } }],
      application_context: { brand_name: "AE Elixir · Sandbox", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING" },
    });
    if (typeof result.id !== "string") throw new Error("PayPal did not return an order ID.");
    return Response.json({ id: result.id }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("PayPal sandbox create-order error:", error);
    return Response.json({ error: "Could not start PayPal sandbox checkout." }, { status: 500 });
  }
}
