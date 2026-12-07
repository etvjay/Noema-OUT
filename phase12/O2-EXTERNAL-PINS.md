# O2 — External pins publication (PREPARED, NOT PUBLISHED)

Do not publish without main-agent approval. Cost: $0 (text in a public repo README).
Venue: the public submission repository Jason creates (GitHub App token cannot create
repos — Jason creates it, connector pushes), plus the same text in the submission form's
repo link. Until this is published, the pins live in-repo only (`phase5/src/pins.ts`)
and a consistent rewrite of capsule + roots + receipt passes internal checks.

## Exact text to publish

```text
Noema on TapeOut — Evidence Capsule v3 (proposed Noema artifact, NOT an official
TapeOut standard. Factory provenance: WAIVED, not PASS.)

Object: obj:phase1-custody-bond-2026 (synthetic, version 1)
Capsule: phase3/phase3-capsule.json, 22,511 bytes,
  sha256 a95231a7c3e651db24091d7a2fec7aee13e7cb5527c98dcffb542b5c287a17e3
As-of: 2026-12-01T10:00:00.000Z
Decision: BLOCK

objectRoot:       0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd
evidenceRoot:     0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a
capsuleRoot:      0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9
commitmentDigest: 0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3
hashingVersion:   noema-hashing-v1
```

## Verify after publishing

From `phase4/`, with the published values (not the in-repo ones):

```text
npm run receipt:verify -- --expect-object-root=0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd --expect-capsule-root=0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9 --expect-commitment=0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3
```

Expected: exit 0, "VERIFIED against external pins". Then change one hex digit of the
object-root pin and re-run: expected exit 1, FAILED at `pin:object-root`. That second run
is what proves the pins are actually being checked, not just printed.

## What counts as closed

O2 closes when the text above is live outside this repository AND the verify command
passes against the published values. Publishing the text without running the verify
command does not close it.

## Publication attempt 2026-12-07 ~05:49 WAT — BLOCKED, venue does not exist

Jason approved the O2 publication at ~05:49 WAT. Execution STOPPED: the venue — the
public submission repository Jason creates — does not exist yet. `~/workspace/noema-tapeout/`
is not a git repo and no public submission repo exists anywhere in the workspace. The
GitHub App token cannot create repos, so no repo was created here. Nothing was published.

Exact step Jason must take: create the empty public repo on GitHub, then tell the main
agent its URL so the connector can push the Phase 6 §7.4 subset and this pin text into
its README. Until then O2 stays OPEN.

## Corrected pin text for obj:nvdax-2026 v2 (supersedes the Phase 3 text above)

The text in the section above pins the Phase 3 synthetic object
(obj:phase1-custody-bond-2026, capsuleRoot 0xb31d48…). The current object is
obj:nvdax-2026 v2. Roots below were verified from the files on 2026-12-07 ~05:49 WAT,
not taken on trust: objectRoot + evidenceRoot from
phase9/phase9-capsule.json `subject`, capsuleRoot from `integrity`, as-of from
`snapshot.asOfIso`. Publish THIS text when the repo exists, not the Phase 3 text.

```text
Noema on TapeOut — Evidence Capsule v3 (proposed Noema artifact, NOT an official
TapeOut standard. Factory provenance: WAIVED, not PASS.)

Object: obj:nvdax-2026 (NVDAX, Backed Assets (JE) Limited, version 2, PARTIALLY_RESOLVED)
Capsule: phase9/phase9-capsule.json
As-of: 2026-12-07T04:30:00.000Z
Decision: no mandate — the Economic Object itself is the deliverable (see Noema correction 2026-12-02)

objectRoot:   0xa8f4d4226ca90be48d638ceb83b778850da5616e3babbdf9ecac84629a681c4f
evidenceRoot: 0x5c45567cff7ea5bca6b72d30e228956bbc4c9c039338062885ee564c32fa9dd9
capsuleRoot:  0x8bd61a4db9634c6a2a9ed35cd7733b5eab0be198f26233538b3bcfe788a73e95
hashingVersion: noema-hashing-v1
```

Verify after publishing: re-run the Phase 9 replay against the published roots
(`phase9/replay/verify.ts`, pinned run 24/24 PASS on the sealed capsule) and confirm
the published roots match the sealed capsule. A re-sealed forgery passes internal
replay and FAILS against the pinned root — that is the check that matters.
