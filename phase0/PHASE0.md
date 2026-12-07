# Phase 0 — Noema-on-TapeOut, Pinned Record

Status: Phase 0 only. No code, no installs, no builds, no tests, no network writes, no signing.
Prepared: 2026-12-01. Submission target: TapeOut Accelerate, 7 Dec 2026 23:59 UTC (provisional per the
official terms). Internal hard stop: 6 Dec 2026.

This file does not modify `tapeout/`, `noema-private/`, or `okx-tapeout-docs/`. Everything below is a
read-only pin of what those directories already establish, plus the four decisions the task asked for
(4D view lock, pre-existing-vs-new split, Phase 1 slice choice, Phase 1 entry/exit criteria).

---

## 1. Pinned specs, chain facts, and addresses

### 1.1 TapeOut protocol specs (TAPs)

| Item | Status | Source | Fetched / checked |
| --- | --- | --- | --- |
| TAP-02 — Circuit Netlist Format and Evaluation Semantics | **Draft**, requires TAP-01 | `https://raw.githubusercontent.com/TapeOutProtocol/TAPs/HEAD/TAPs/TAP-02.md` (checked at commit `527477e` per `tapeout/docs/RESEARCH_LEDGER.md`) | Local copy `okx-tapeout-docs/tap-TAP-02.md`, fetched 2026-12-01 |
| TAP-10 — DeWEB Access and Messaging Layers | **v1.1, Draft** | `https://raw.githubusercontent.com/TapeOutProtocol/TAPs/HEAD/TAPs/TAP-10.md` (checked at commit `8dc19e4`) | Local copy `okx-tapeout-docs/tap-TAP-10.md`, fetched 2026-12-01 |
| TAP-21 — factory-implementation gate (Base/X Layer `0x74956236…`, BNB `0xa68cCF…`) | **Missing from this pull. Known only second-hand.** `tapeout/docs/RESEARCH_LEDGER.md` (2026-11-22 entry) cites it from TAPs HEAD (last commit 2026-11-10) as requiring the factory slot to equal `0x74956236Ab64eD143933040B4137E8A352e4d17b` on Base and X Layer, and `0xa68cCF…` on BNB — a gate the live X Layer slot (`0x336e…`) fails. `okx-tapeout-docs/SOURCES.md` explicitly lists TAP-21 as "not fetched (out of scope for this pack; fetch on demand)." | Not pulled into `okx-tapeout-docs/`; no local copy exists. Fetch it before relying on its gate text verbatim. |

TAP-01 (the proposal-process TAP that TAP-02 depends on) is present locally at
`okx-tapeout-docs/tap-TAP-01.md`; TAP-11, TAP-12, TAP-13 are also present but out of scope for Phase 0–1.

### 1.2 TapeKit SPEC

- **TapeKit SPEC v0.2 (Draft, 2026-09-13)** — `tape://` on-chain website spec: URL format
  `<#ID>.<processor>.tape`, resolution, verification, site isolation.
- Source: `https://raw.githubusercontent.com/TapeOutProtocol/TapeKit/HEAD/SPEC.md`.
- Local copy: `okx-tapeout-docs/07-tapekit-spec.md` (+ README companion `07b-tapekit-readme.md`), fetched 2026-12-01.
- **Caveat carried from the research and the integration truth file:** the spec's own worked example and
  on-chain comparison target **BNB Smart Chain (chain 56)**, not X Layer. X Layer use is the TapeOut
  Accelerate extension, not something the spec itself establishes. Do not copy the BNB-specific
  (`chain.mainnet.test.mjs`) assertions unchanged into an X Layer check.

### 1.3 X Layer network

| Network | Chain ID | RPC | Source |
| --- | --- | --- | --- |
| Mainnet | **196** (`0xc4`) | `https://rpc.xlayer.tech`, `https://xlayerrpc.okx.com` | `okx-tapeout-docs/02-xlayer-network-information.md` and `08-xlayer-rpc-endpoints.md` (OKX docs, fetched 2026-12-01) |
| Testnet | **1952** (`0x7a0`) | `https://testrpc.xlayer.tech/terigon`, `https://xlayertestrpc.okx.com/terigon` | same sources |

Public RPC is rate-limited to 100 req/s/IP (`08-xlayer-rpc-endpoints.md`). OKB is the gas token on both
networks.

### 1.4 TapeOut factory (X Layer mainnet)

| Item | Value | Status |
| --- | --- | --- |
| Factory proxy | `0x1f09DAeFA827f02CBb40967cc91b259763760761` | Has code; confirmed by two independent RPC providers (`rpc.xlayer.tech`, `xlayer.drpc.org`), `tapeout/docs/RESEARCH_LEDGER.md`, 2026-11-16 and 2026-11-22 |
| Live implementation (EIP-1967 slot) | `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` | Live since block `75368048` (`2026-11-08T11:24:44Z`); matches neither TAP-10's entry (`0x74956236…`) nor TapeKit's pinned entry (`0xb41c1e76…`) |
| Factory owner | `0xb3d85b42a045c1a88d800cad0f55d2566a4d3138` (3-of-5 Safe) | Not sealed (`isSealed()` = false) |
| **Factory provenance gate** | **`WAIVED`, not `PASS`** | See §1.5 |

### 1.5 Factory provenance gate status: WAIVED, not PASS

Per `tapeout/docs/TAPEOUT_INTEGRATION_TRUTH.md` ("User waiver, 2026-11-16") and
`tapeout/docs/RESEARCH_LEDGER.md`:

- The **original feasibility gate stays `BLOCKED`**. No first-party deployment record, release note, or
  verified source binds `0x336e…` to a known TapeOut release. Sourcify returns 404 for it; BscScan shows
  its BNB counterpart as unverified.
- On 2026-11-16 the user chose **"Waive, public basis"** for exactly two named checks:
  `factoryImplementationSourceVerification` and `factoryInitializerNumericSemantics`. The waiver is scoped
  to the X Layer factory implementation `0x336e…` only. Both waived checks stay `BLOCKED` in the record;
  the waiver changes how they gate the build, not their underlying state.
- `factoryImplementationCompatibility` is **not** covered by the waiver. A 2026-11-22 read-only
  compatibility check found the live implementation behaves identically to the old one for the specific
  registry reads the adapter uses (`cpuCount`, `cpuAt`, `isCPU`, `owner`, `isSealed`) at one block, but this
  does not establish source-level equivalence or cover write paths. This check stays `BLOCKED`.
- `containerOpened` is `NOT_IMPLEMENTED`. `overallFeasibilityGate` stays `BLOCKED`.
- Every Evidence Capsule (v2, in `tapeout/`) carries a `provenance` field with this exact label
  (`tapeout/packages/evidence-capsules/src/types.ts`, `FACTORY_PROVENANCE_LABEL`):
  `state: "WAIVED"`, `verified: false`, `scope: "factory provenance only"`. **Capsule v3 must preserve
  this same non-PASS, scoped labeling** — the waiver does not become a pass by being carried into a new
  schema version.
- Nothing authorizes signing, broadcasting, deploying, opening a container, or spending fees. That
  remains true independent of the waiver.

---

## 2. The 4-dimensional view (locked, as confirmed by the user)

The user confirmed this framing (see
`goals/noema-on-tapeout-for-tapeout-accelerate/files/parallel-deep-research-telegraph-hackathon-2026-12-01-summary.md`,
which flags it as "a useful interpretation in the research, not a verbatim four-axis standard confirmed in
the reviewed docs" prior to user confirmation). For this build it is locked as:

1. **Economic identity** — what claim, instrument, or class is this? (`PRODUCT_TRUTH.md`: "Technical
   representation and economic identity remain distinct.")
2. **Representation** — where and how is it represented: chain, contract, token standard, wrapper, or
   other record?
3. **Rights and obligations** — who owes what to whom; redemption, transfer, priority, and eligibility
   conditions.
4. **Evidence + time** — which documents, attestations, and observations support each claim; what is
   missing, inferred, conflicting, revoked, or stale; and time cutting across all four dimensions:
   - **effective time vs. observation time** are distinct fields, never collapsed into one timestamp;
   - **historical canonical versions are immutable** (`PRODUCT_TRUTH.md` invariant 11: "Historical
     canonical versions are never silently overwritten");
   - every assertion carries an **explicit "as of"**, never an implicit "now."

This maps directly onto the existing Noema data model already vendored/implemented in
`noema-private/packages/economic-kernel` and `noema-private/packages/schemas` (classification,
representations, rights, obligations, restrictions, economics, claims/evidence/attestations/exceptions,
provenance, verification — all present in `EconomicObject`), and onto `HASHING_SPEC.md`'s explicit
exclusion of `createdAt`/`updatedAt` from the object root (operational time is separate from the
semantic/economic content that gets hashed).

**Evidence Capsule v3 is a proposed Noema artifact, not an official TapeOut standard.** No TAP, no
TapeKit document, and no first-party TapeOut source defines "Evidence Capsule" at any version. The only
versioned Evidence Capsule that currently exists is `evidence-capsule/v2`, implemented in
`tapeout/packages/evidence-capsules/` — itself a Noema/TapeOut-adapter invention, not a TapeOut-issued
schema. Capsule v3 (Phase 3) continues that same proposed-artifact status; it must never be presented to
judges or in the submission as an official TapeOut format.

---

## 3. Pre-existing work vs. event-period new work

| Area | Pre-existing (already in `tapeout/` or `noema-private/`, read-only for this task) | Phase 1–6 must newly build |
| --- | --- | --- |
| **Evidence Capsule** | `evidence-capsule/v2` schema, builder, chain/root hashing, replay, outcome rules — `tapeout/packages/evidence-capsules/` (schema.ts, builder.ts, chain.ts, replay.ts, criteria.ts, evaluate.ts). Binds a Noema object ref + a *single 2-bit TapeOut evaluation circuit* result + a fixed criterion list into one root. | **Evidence Capsule v3**: extends the subject/snapshot/program/policy/execution/evidence/receipt/integrity shape described in the research plan — explicit chain snapshot (block number/hash, `asOf`, observation time, validity window), REF dependency manifest, multi-criterion 4D policy inputs, and the same non-PASS factory-provenance label carried forward unchanged. |
| **TapeOut adapter** | Read-only adapter — `tapeout/adapters/tapeout/` — verifies ABI, chain ID, factory/processor identity, and `REF` composition through `eth_call` reads only (`identity.ts`, `composition.ts`, `evaluation.ts`). Publication steps (`publication.ts`, `publication-verify.ts`) are built and unit-tested but blocked from live use by the provenance gate. | **Noema-native TapeOut projection**: encoding a full 4D policy evaluation (not just one 2-bit eval call) as TapeOut circuit inputs/outputs, and a REF-composition plan for a 4D decision circuit built from smaller admissibility/validity/compatibility/eligibility circuits (see §5 and `PHASE1-ENTRY.md`). |
| **Workbench** | Next.js app (`tapeout/apps/web/`) — second-session capsule reader, object/evidence panel, policy-evaluation panel, publication control UI, all wired to the v2 capsule shape and the single demo object/policy below. | UI updates to show the 4D object view, multi-circuit decision composition, and v3 capsule fields; a comparator for the semantic-case demos (§6). |
| **Noema kernel / schemas / registry** | `noema-private/packages/economic-kernel` (`EconomicObject` reducer, lineage tracing, X Layer chain-ID validator), `noema-private/packages/schemas` (zod schemas: claim/evidence/authority/outcome/relationship enums), `noema-private/packages/noema-core` (`mandate.ts` — `evaluateMandate` producing `ALLOW`/`BLOCK`/`CONDITIONAL` decisions with reason codes; `ingestion.ts`, `versioning.ts`, `viewmodel.ts`, `watch.ts`, `registry-client.ts`). `noema-private/contracts/src/NoemaRegistry.sol` (on-chain registry contract, not deployed to X Layer). A minimal read-only snapshot of five Noema packages is also vendored into `tapeout/vendor/noema/packages/` at commit `d8a2cc3` (canonicalization, economic-kernel, noema-core, schemas, verification). | **4D policy circuits**: translate `evaluateMandate`'s TypeScript decision logic (expiration, verification status, object state, asset-class allow/deny lists, required claims, required evidence freshness) into deterministic TapeOut NAND/LATCH/REF circuits whose `eval`/`step` calls reproduce the same `ALLOW`/`BLOCK`/`CONDITIONAL`→`REVIEW` decision on-chain, bound to one object's canonical root. |
| **Demo object / policy** | `tapeout/apps/web/src/data/demo-object.ts` (one fixed `BOND`/`CUSTODIED_COLLATERAL` `EconomicObject`, "obj:demo-custody-bond", with a verified custody claim, a stale legacy NAV claim, and an AI-inferred risk rating) and `demo-policy.ts` (one criterion, `criterion:custody-attested`, mapped onto the existing 2-bit evaluation circuit's output bit 0). `noema-private/fixtures/semantic-cases/` holds two JSON semantic-case fixtures (`similar-non-equivalent.json` — share-class mismatch; `evidence-failure.json` — stale NAV → `BLOCK`). | **Demo for Phase 1–6**: one new synthetic asset and one new user/action pair (chosen in §4) run through the full 4D policy-circuit chain and sealed in a v3 capsule, plus a small adversarial set built on the existing semantic-case fixture pattern (supported mapping / blocked / `REVIEW`-uncertain), per the research plan's Phase 3 and 5 demo script. |
| **QA / integrity records** | `tapeout/qa/tapeout-integrity.json` (recorded feasibility state, waiver, label definitions — QA reads it, never rewrites it), `tapeout/docs/RESEARCH_LEDGER.md`, `tapeout/docs/TAPEOUT_INTEGRATION_TRUTH.md` (both read in full for this record). `noema-private/qa/noema-integrity.json` (not read in detail here; out of scope for Phase 0). | Updated/extended QA gates once Capsule v3 and the 4D circuits exist — not started.

---

## 4. First vertical slice: one user, one action, one synthetic asset

**User:** a **mandate holder** — a portfolio manager or allocator operating under an explicit investment
mandate (the same role `noema-private/packages/economic-kernel`'s `Mandate` type and
`noema-core/mandate.ts`'s `evaluateMandate` already model: expiry, allowed/prohibited asset classes,
required claims, required evidence freshness).

**Action:** **evaluate whether a proposed acquisition of one position satisfies the mandate**, producing an
`ALLOW` / `BLOCK` / `REVIEW` decision with explicit reason codes — mirroring `MandateDecision` in
`noema-core/mandate.ts`, re-expressed as a deterministic TapeOut circuit evaluation instead of a plain
TypeScript function call.

**Synthetic asset (no live asset, no live API dependency):** one new **synthetic custodied bond**
`EconomicObject`, built in the same shape and spirit as the existing `demo-object.ts` fixture (a `BOND`
with `CUSTODIED_COLLATERAL` secondary classification, one `VERIFIED` custody claim, one claim with a
deliberately **stale** evidence item, and one `INFERRED` (AI-sourced) claim) but newly authored for this
event period, with its own object ID, evidence set, and hash roots, so Phase 1's capsule is not a copy of
the pre-existing v2 demo capsule.

**Justification:** This combination needs no live RPC write, no custody or market API, no OKX
Onchain OS/Cambrian keys, and no new chain-write capability — it only needs one more read-only TapeOut
`eval`/`step` call pattern, already proven to work against the live factory by the existing adapter and
probe. It directly exercises all four locked dimensions at once (identity: `BOND`/`CUSTODIED_COLLATERAL`;
representation: one on-chain custody record; rights/obligations: mandate eligibility rules; evidence+time:
a verified claim, a stale claim, and an inferred claim with distinct `observedAt`/`fetchedAt`), and it
reuses code and conventions the repository already has in production shape (`Mandate`/`MandateDecision`,
the v2 capsule's object/evidence binding, the existing semantic-case fixture format), which minimizes new
surface area before the 6 Dec internal hard stop. It also produces the clearest judge-facing demo: a
mandate rule that fails closed on stale evidence is a concrete, explainable "why this can't be verified"
story, which the research plan identifies as the strongest demo narrative.

---

## 5. Phase 1 entry and exit criteria

**Entry criteria (must hold before Phase 1 work starts):**

- This Phase 0 record exists and is reviewed; the 4D view, pre-existing/new split, and user/action/asset
  choice above are accepted.
- No code, dependency install, build, or test has been run as part of Phase 0 (true as of this record).
- TAP-02, TAP-10, TapeKit SPEC, and the X Layer chain/RPC facts in §1 are available locally for reference
  without any further network fetch.
- The factory-provenance gate status (`WAIVED`, scoped, not `PASS`) is understood and will be carried
  into every new artifact's wording — nothing in Phase 1 claims the gate passed.

**Exit criteria (Phase 1 is done when all of the following hold):**

- One synthetic `EconomicObject` (the custodied bond in §4) exists with a canonical object root and
  evidence root computed per `HASHING_SPEC.md` (RFC 8785 JCS, Keccak-256, the documented domains), built
  without copying the existing `demo-object.ts` fixture verbatim.
- One genuine TapeOut policy circuit call (an `eval` or `step` read, following the existing adapter's
  verified ABI pattern) runs on X Layer mainnet (chain 196) against that object's derived criterion
  inputs, and the result is captured.
- A local, independent replay reproduces the same object root, evidence root, and circuit result from the
  same inputs (the "replay contract" `HASHING_SPEC.md` already requires).
- The result and its inputs are packaged into one capsule-shaped, inspectable record (this can still be
  `evidence-capsule/v2`-shaped at the end of Phase 1; the v3 shape is Phase 3's deliverable) that a second,
  independent process can open and verify without re-deriving anything from scratch.
- Every artifact produced states plainly that factory provenance is `WAIVED`, not `PASS`, and that
  Evidence Capsule v3 (once it exists) is a proposed Noema artifact, not an official TapeOut standard.
- No signing, broadcast, deployment, container opening, or fee spend occurred.

---

## 6. Open questions / deferred decisions

- **Cambrian API and OKX Onchain OS keys are DEFERRED.** Do not request them, do not use them. They are
  Phase 2+ candidates only, and only if a concrete, justified need appears (e.g., richer market data for a
  non-synthetic demo asset) — not by default.
- TAP-21's exact text is not present locally; its gate values are known only second-hand through
  `tapeout/docs/RESEARCH_LEDGER.md`'s citation. Fetch and read it directly before citing its gate
  conditions in any submission-facing document.
- The factory's `factoryImplementationCompatibility` check remains `BLOCKED` (not covered by the 2026-11-16
  waiver). If Phase 4 (provenance/receipts) needs a compatibility claim stronger than the 2026-11-22
  read-only spot check already on record, that gap is still open.
- TapeKit's own compatibility test (`chain.mainnet.test.mjs`) targets BNB Smart Chain explicitly; no
  equivalent first-party X Layer test exists. Whether to write an X-Layer-specific analog, and under what
  gate label, is undecided.
- The exact shape of Evidence Capsule v3 (fields beyond the research plan's sketch: Subject / Snapshot /
  Program / Policy / Execution / Evidence / Receipt / Integrity) is not finalized — only sketched in the
  research summary. `PHASE1-ENTRY.md` scopes Phase 1 to not require v3 yet.
- Team size, jurisdictional exclusions, demo-video duration, and numerical judging weights for TapeOut
  Accelerate are not established in the fetched terms (`okx-tapeout-docs/01-tapeout-accelerate.md`); the
  deadline itself is stated as provisional by the organizer.
- Whether any part of this build should also target Telegraph Hackathon Season II is out of scope: its
  submission window (closed 1 Dec 2026, per the research summary) had already passed before this record was
  written, and the task scope here is TapeOut Accelerate only.

## Sources consulted for this record

- `tapeout/AGENTS.md`, `noema-private/AGENTS.md` (house rules)
- `noema-private/PRODUCT_TRUTH.md`, `noema-private/HASHING_SPEC.md`
- `tapeout/docs/TAPEOUT_INTEGRATION_TRUTH.md`, `tapeout/docs/RESEARCH_LEDGER.md`
- `okx-tapeout-docs/SOURCES.md`, `01-tapeout-accelerate.md`, `02-xlayer-network-information.md`,
  `08-xlayer-rpc-endpoints.md`, `07-tapekit-spec.md`, `07b-tapekit-readme.md`, `tap-TAP-02.md`, `tap-TAP-10.md`
- `tapeout/packages/evidence-capsules/src/{schema,types}.ts`, `tapeout/adapters/tapeout/src/{index,abi}.ts`,
  `tapeout/apps/web/src/data/{demo-object,demo-policy}.ts`
- `noema-private/packages/noema-core/src/mandate.ts`, `noema-private/packages/schemas/src/index.ts`,
  `noema-private/packages/economic-kernel/src/index.ts`, `noema-private/fixtures/semantic-cases/*.json`
- `goals/noema-on-tapeout-for-tapeout-accelerate/GOAL.md` and the deep-research summary in that goal's
  `files/` directory
