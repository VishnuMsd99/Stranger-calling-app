---
name: webtooliner-billing
description: Use for Webtooliner paid call previews, INR quotes, connected-time charging, caller limits, host earnings, receipts, payment retries, refunds and payout reconciliation. Exercise synthetic data or a sandbox.
---

# Paid calls and host earnings

Read the existing rate configuration, provider capability, consent terms and state transitions. Treat the numbers below as test fixtures only. Do not overwrite configured rates, connect live accounts or transfer funds. Preserve any existing sandbox boundary. If only an audit was requested, return findings and tests without changing code.

## Check both sides

1. Separate the free introduction from paid delivery. Pause at preview expiry. Record explicit agreement to the quote, rate version and maximum amount. A timeout, silence, old approval or unverified payment result starts no paid time.
2. Use integer paise. Let the server own the trusted connected intervals. Check both participants, join and disconnect times, media interruption, final exit and cap. Exclude waiting, preview, payment screens and recovery. A UI timer cannot establish a charge.
3. Reconcile overlapping and duplicate events once. For the example policy, combine eligible milliseconds before rounding down to complete seconds and apply the cap across all reconnects. Keep a fresh permission decision separate from a payment retry.
4. Use a stable operation key for authorisation, capture, payable, refund and payout. Reconcile any unknown provider status before another attempt. Never mark a pending payout as paid. Distinguish unused authorisation, actual refund, platform costs and host deductions.
5. Test caller and host receipts against the journal. Show gross host pay, deductions, availability, payout status and a dispute route. An early safety exit ends accrual and preserves already earned amounts under the agreed policy.

## Synthetic examples

Use a 15-second free preview, 10 paise per paid second for the caller, 6 paise per paid second for the host and a 300-second cap. Assert independently calculated results.

| Input | Caller paise | Host paise |
| --- | ---: | ---: |
| Preview and decline | 0 | 0 |
| Approved, no delivered audio | 0 | 0 |
| 137 eligible seconds | 1370 | 822 |
| 45 s connected, 20 s gap, 55 s connected | 1000 | 600 |
| 340 eligible seconds with the 300 s cap | 3000 | 1800 |

For 137 seconds with a 3000-paise hold, the unused authorisation is 1630 paise if the provider supports partial capture. A repeated capture notification must produce the same journal and receipt. Test one missing callback, a delayed callback after cancellation, duplicate payout and a disputed session. If a payment rail cannot support this model, document the gap and leave it in simulation.

Return the tested amounts, outstanding provider assumptions, changed files, tests run and any unresolved financial difference. Keep secrets and beneficiary identifiers out of the report.
