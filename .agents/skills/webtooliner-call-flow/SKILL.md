---
name: webtooliner-call-flow
description: Use for Webtooliner mobile or web changes to matching, chat, microphone permission, voice, video consent, connection recovery or call controls. Trace the existing implementation and test each relevant state with two synthetic participants.
---

# Call flow and mobile UI

Start with the user’s requested change. For a review request, report findings without editing. For a build request, implement the smallest compatible change, add regression tests and run the relevant checks.

## Discover the implementation

1. Inspect the actual manifests, routes, client state, signalling events, media SDK and server authorisation checks. Quote paths and symbols. Mark unknowns. Keep existing working interfaces compatible.
2. Identify which clients exist. Use the project's Flutter, native Android, React Native or web conventions. Reuse its media transport. Do not introduce a new provider or framework for an isolated screen change.
3. Map the affected states. Start with idle, queue, offer, accepted, connecting, connected, interrupted, reconnecting, ended. For each changed transition identify its owner, cancellation rule, timeout and cleanup. Keep paid and free entry points separate.

## Implement and check

- Allow text chat without microphone permission. If audio is declined, keep text available. Ask for camera access only after a camera action. Offer the choice to stay in audio.
- Require both current participants to consent before publishing a camera track. Use an avatar before consent. A local blur cannot establish whether a remote peer received video.
- On Hide, end local video publication immediately. On report, disconnect, reconnect, session change or backgrounding, invalidate previous video consent. Check the actual SDK behaviour in this repository.
- Keep End, Report and Block reachable with the keyboard open, at large text sizes and on a small screen. Check Malayalam labels and screen-reader names. Prevent ordinary navigation from stranding an active microphone.
- Preserve safety actions during reconnects and slow requests. End locally without waiting for a network acknowledgement. Stop owned media tracks and release audio focus, subscriptions, timers and active room membership. Avoid duplicate room creation on retry.
- For an affected paid path, coordinate with the billing tests. Verify the app does not keep charging through a media interruption.

## Verify with synthetic users

Use local or staging participants A and B. For text, check held messages, explicit voice upgrade, refusal and return. For video, separately check zero grants, one grant, both grants, withdrawal, reconnect and a stale grant. Check actual remote track or frame evidence before claiming the camera is private. Test switching networks, denied permissions and a second tap on End. Never involve a real stranger in automated testing.

Report the changed files, checks executed and remaining physical-device checks. State whether evidence came from a mock, actual media transport or real devices.
