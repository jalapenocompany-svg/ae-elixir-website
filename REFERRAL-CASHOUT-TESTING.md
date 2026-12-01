# Referral cash-out preview test

The cash-out feature is additive. It adds payout preferences, a global minimum (initially $100), cash-out request records, and database functions for reserving/releasing earned balance. It does not update orders, inventory, payment status, past referral earnings, or existing credit codes.

## Before opening the preview

The preview uses the project's configured Supabase environment. Apply `supabase/migrations/202611290001_referral_cashouts.sql` in Supabase SQL Editor before opening the Referrals area; otherwise the new API fields and tables will not exist. Keep the SQL result and confirm it succeeds before testing. The existing production deployment continues to run its current code until this PR is merged and deployed.

## Affiliate portal checks

1. Open the Vercel preview URL and sign in to a test affiliate account with at least $100 of available balance.
2. Save each preferred method you need to check: Zelle, PayPal, Cash App, Cash, or Other. For non-cash methods, enter only a handle, payment email/phone, or brief instructions. Do not enter passwords, bank logins, full account numbers, or verification codes.
3. Confirm the portal shows the $100 minimum and that an amount below it cannot be submitted.
4. Submit a cash-out request at or above the minimum. Confirm the amount leaves the available balance, appears as pending, and the request captures the selected payout method and details.
5. Confirm a second pending request is blocked. Try creating a discount code from the remaining available balance; it should not include the amount reserved by the pending cash-out.
6. Cancel the pending request from the affiliate portal. Confirm the reserved amount becomes available again.

## Admin portal checks

1. Open **Master Admin → Referrals → Cash-outs**. Confirm the pending request, affiliate, requested amount, and saved payout details are visible.
2. Decline the request with a reason. Confirm the affiliate sees the update and the balance becomes available again.
3. Change the global minimum temporarily, save it, and confirm the affiliate portal displays the new amount. Set it back to **$100.00** after testing.
4. To test the **Mark as paid** path, send a real payout to the test affiliate first, then record the transaction ID or a note describing how it was sent. Marking a request paid permanently counts that amount as paid out and removes it from available balance.

## Balance rules

Credit codes and cash-outs reserve from the same earnings. A pending request can be cancelled by the affiliate or declined by the admin; either action releases the reservation. Paid requests remain in the payout history and stay deducted from available balance. The minimum setting applies to new requests and does not change existing ones.
