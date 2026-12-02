import { createClient } from "@supabase/supabase-js";

const API = "https://api-m.sandbox.paypal.com";

function requireSandboxCredentials() {
  const previewOrLocal = process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";
  if (!previewOrLocal || process.env.PAYPAL_MODE !== "sandbox" || !process.env.PAYPAL_SANDBOX_CLIENT_ID || !process.env.PAYPAL_SANDBOX_CLIENT_SECRET) {
    throw new Error("PayPal sandbox is not configured.");
  }
}

export async function getPayPalAccessToken() {
  requireSandboxCredentials();
  const credentials = Buffer.from(`${process.env.PAYPAL_SANDBOX_CLIENT_ID}:${process.env.PAYPAL_SANDBOX_CLIENT_SECRET}`).toString("base64");
  const response = await fetch(`${API}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== "string") throw new Error("PayPal sandbox authentication failed.");
  return result.access_token as string;
}

export async function paypalRequest(path: string, method: "POST" | "GET", body?: unknown) {
  const token = await getPayPalAccessToken();
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "PayPal-Request-Id": crypto.randomUUID() },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error("PayPal sandbox could not complete the request.");
  return result;
}

export function paypalDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("PayPal sandbox requires server-side Supabase credentials.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
