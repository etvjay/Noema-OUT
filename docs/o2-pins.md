# O2 — External pins publication (PREPARED, NOT PUBLISHED)

Do not publish without main-agent approval. Cost: $0 (text in a public repo README).
Venue: the public submission repository Jason creates (GitHub App token cannot create
repos — Jason creates it, connector pushes), plus the same text in the submission form's
repo link. Until this is published, the pins live in-repo only (`packages/replay-demo/src/pins.ts`)
and a consistent rewrite of capsule + roots + receipt passes internal checks.

## Exact text to publish — obj:nvdax-2026 v6 (CURRENT)

Re-verified 2026-12-07 ~16:30 WAT against the sealed `phase9/phase9-capsule.json`: objectRoot,
evidenceRoot, capsuleRoot, as-of and file sha256 below all match the sealed v6 capsule. No v5 root
remains in the text to publish — the only v5 mentions in this file are the predecessor-chain
history line below and the superseded-section note, both correct as history. Publication still
waits on the public repo (see the blocked attempt below); do not publish without main-agent
approval.

Publish THIS text when the repo exists. It supersedes every earlier pin text in this
file (the Phase 3 synthetic-bond text and the v2 text below are wrong for the current
object — do NOT publish them). Roots verified from the sealed files on 2026-12-07
~14:10 WAT: objectRoot + evidenceRoot from `phase9/phase9-capsule.json` `subject`,
capsuleRoot from `integrity`, as-of from `snapshot.asOfIso`, sha256 of the capsule
file computed live.

```text
Noema on TapeOut — Evidence Capsule v3 (proposed Noema artifact, NOT an official
TapeOut standard. Factory provenance: WAIVED, not PASS.)

Object: obj:nvdax-2026 (NVDAX, Backed Assets (JE) Limited, version 6, PARTIALLY_RESOLVED)
Capsule: phase9/phase9-capsule.json, 135,110 bytes,
  sha256 0b3fe4ca5aba03e1275146495ef84e9dd5d715060cb6d1942107d62c544077ad
As-of: 2026-12-07T08:46:00.000Z
Decision: no mandate — the Economic Object itself is the deliverable (see Noema correction 2026-12-02)

objectRoot:   0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6
evidenceRoot: 0x47163fe06af1640a76ed0e7bfb2a4eb0fc2c866a9961c6b56d6d718e2533b13d
capsuleRoot:  0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212
hashingVersion: noema-hashing-v1
```

Predecessor chain (for reference, not pins): v6 capsuleRoot `0x6fd8d855…`
supersedes v5 `0x4898ebca…`, v4 `0x7ad5870a…`, v3 `0x9dea74a2…`, v2 `0x8bd61a4d…`.

## Verify after publishing

Re-run the Phase 9 replay against the published roots (pinned run 24/24 PASS on the
sealed capsule). From `phase9/`, the replay CLI takes the capsule path and the two
expected roots as positional arguments:

```text
npx tsx cli/replay-capsule.ts phase9-capsule.json 0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6 0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212
```

Expected: exit 0, `overall=PASS checks=24`. Then change one hex digit of the object-root pin
and re-run: expected exit 1, `FAIL pins.objectRoot — pinned objectRoot must match the
recomputed root`. That second run is what proves the pins are actually being checked,
not just printed. Both runs were proven on 2026-12-07 ~14:10 WAT against the sealed
v6 capsule (good run exit 0, tampered run exit 1). A re-sealed forgery passes
internal replay and FAILS against the pinned root — that is the check that matters.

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

---

## SUPERSEDED — Pin text for obj:phase1-custody-bond-2026 (Phase 3, synthetic)

Do NOT publish this. It pins the Phase 1 synthetic bond, not the current object.
Kept only as history: the audit of 2026-12-07 found the checklist claiming this text
had been "corrected to v5 roots" — false; it was never corrected. The v6 text above
is the correction.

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

## SUPERSEDED — Corrected pin text for obj:nvdax-2026 v2

Superseded by the v6 text above. Kept as history.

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
