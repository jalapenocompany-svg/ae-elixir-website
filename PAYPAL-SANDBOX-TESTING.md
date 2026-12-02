# PayPal sandbox preview

This checkout is sandbox only. The server rejects PayPal calls outside local development and Vercel Preview, and it only uses PayPal's sandbox API host. Do not put live credentials in these variables.

## Preview environment variables

Add these to the Vercel **Preview** environment only, then redeploy the preview:

```text
PAYPAL_MODE=sandbox
PAYPAL_SANDBOX_CLIENT_ID=<sandbox client ID>
PAYPAL_SANDBOX_CLIENT_SECRET=<sandbox secret>
NEXT_PUBLIC_PAYPAL_SANDBOX_ENABLED=true
NEXT_PUBLIC_PAYPAL_SANDBOX_CLIENT_ID=<same sandbox client ID>
```

`SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SUPABASE_URL` must already be set in Preview for the payment routes to validate and update the saved order. The client ID is public; the secret must remain a server-only variable. Keep live PayPal credentials out of Preview and out of source control.

For local testing, add the same sandbox values to `.env.local` (the server checks that `PAYPAL_MODE` is exactly `sandbox`). Do not copy production credentials into the local file.

## What the preview does

1. Checkout shows a separate **PayPal (Sandbox)** choice when the preview flag and sandbox client ID are present.
2. Place Order saves a pending order using the existing checkout and inventory flow.
3. PayPal's sandbox approval buttons appear in the order confirmation window. The buyer uses a PayPal sandbox test account.
4. The server checks the saved order and amount, captures the approved sandbox order, then marks the internal order paid only after PayPal reports a completed capture.

Closing the PayPal window leaves the order pending. The existing unpaid-order process can handle it. No live funds are moved. The sandbox path currently updates payment status but does not store the PayPal capture ID or send a separate payment-received email; those should be completed before any production payment integration.
