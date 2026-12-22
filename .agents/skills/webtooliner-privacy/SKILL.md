---
name: webtooliner-privacy
description: Use for reviewing or implementing Webtooliner anonymous profiles, adult eligibility, chat safety, block and report, host privacy, notification previews, app account deletion or access to participant information.
---

# Participant privacy and safety

Scope work to the repository and permitted test environment. Use fictional accounts with distinctive synthetic data and ordinary supported user actions. Keep production credentials, private customer records and real communications out of testing.

## Follow each data field

Trace the feature from input through storage, server response, notifications, analytics, support views and deletion. Return a field map that distinguishes what the participant, peer, staff and service provider can see.

- Keep phone, email, real name, age documents, OTP, banking and payout data out of peer payloads, public identifiers, URLs, events and push previews. Use scoped aliases and an opaque account reference. Clarify that voice and image can identify someone.
- Gate matching, invitations, messages, room re-entry and hosting using server-side eligibility. Unknown, expired and denied age results must stay out of adult sessions. Keep review and support available. A selected checkbox alone does not verify an adult.
- Check that the app lets people leave, report content, report a person and block independently. Make reporting reachable after the session. A block must stop further delivery and pending invitations across clients. A changed public alias must not reset a block.
- For suspected child exploitation or immediate danger, route the case to the approved urgent process. Use synthetic event codes in drills. Never ask ordinary testers to obtain, copy or redistribute harmful evidence.
- Keep report records restricted. No default audio recording or transcript collection. Check that deletion requires private ownership verification. Apply the approved retention schedule and record what was removed or retained and why.
- Never promise anonymity, end-to-end encryption, recording prevention or legal compliance on the basis of interface text. Identify exactly what evidence supports a privacy statement.

## Verify

Use synthetic people A, B and a second signed-in device for A. Test before and after a block, reconnect, alias change, mutual-invite expiry and account deletion. Confirm the affected views and server responses agree. Ensure a public alias alone cannot delete an account. Verify no private fixture values enter logs or analytics.

Return findings ordered by user impact, affected code paths, a minimal fix and a test for each. Identify any untested vendor or policy dependency. For audit-only requests, do not change files.
