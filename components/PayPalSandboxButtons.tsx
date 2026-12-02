"use client";

import { useEffect, useRef, useState } from "react";

declare global { interface Window { paypal?: any } }

export default function PayPalSandboxButtons({ orderId, onPaid }: { orderId: string; onPaid: () => void }) {
  const elementRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_SANDBOX_CLIENT_ID;

  useEffect(() => {
    if (!clientId || !elementRef.current) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.paypal || !elementRef.current) return;
      window.paypal.Buttons({
        style: { layout: "vertical", shape: "pill", label: "paypal", color: "gold", height: 46 },
        createOrder: async () => {
          setBusy(true); setError("");
          const response = await fetch("/api/paypal/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ internalOrderId: orderId }) });
          const result = await response.json();
          if (!response.ok || !result.id) { setBusy(false); throw new Error(result.error || "Unable to start sandbox checkout."); }
          return result.id;
        },
        onApprove: async (data: { orderID: string }) => {
          const response = await fetch("/api/paypal/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ internalOrderId: orderId, paypalOrderId: data.orderID }) });
          const result = await response.json();
          if (!response.ok || !result.ok) throw new Error(result.error || "Payment could not be confirmed.");
          setBusy(false); onPaidRef.current();
        },
        onCancel: () => setBusy(false),
        onError: (problem: unknown) => { console.error("PayPal sandbox button error:", problem); setError(problem instanceof Error ? problem.message : "PayPal sandbox checkout could not be completed."); setBusy(false); },
      }).render(elementRef.current).catch((problem: unknown) => { if (!cancelled) { setError(problem instanceof Error ? problem.message : "Could not load PayPal sandbox."); setBusy(false); } });
    };
    if (window.paypal) { render(); return () => { cancelled = true; }; }
    const script = document.createElement("script");
    script.src = `https://www.sandbox.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture&components=buttons`;
    script.async = true; script.onload = render; script.onerror = () => setError("Could not load PayPal sandbox. Try refreshing the page."); document.body.appendChild(script);
    return () => { cancelled = true; };
  }, [clientId, orderId]);

  return <div className="mt-4">
    <div ref={elementRef} aria-label="PayPal sandbox payment buttons" />
    {busy && <p className="mt-2 text-center text-sm text-[#6F655C]" role="status">Connecting to PayPal sandbox…</p>}
    {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
    <p className="mt-3 text-center text-xs text-[#8F8276]">Sandbox test only. No live funds are moved.</p>
  </div>;
}
