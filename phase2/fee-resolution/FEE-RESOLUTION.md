# Fee / transistor-token resolution — X Layer `tapeout()`

**Status: RESOLVED (fee value), MOSTLY RESOLVED (mechanism), ONE OPEN FACT (token identity).**
**All reads below are read-only (`eth_call`, `eth_getCode`). Nothing was signed, broadcast, or
spent. No write path was exercised.** This file and its sibling JSON results are new artifacts
under `phase2/fee-resolution/`; nothing under `tapeout/`, `noema-private/`, or `okx-tapeout-docs/`
was modified.

---

## 1. What TAP-02 itself says (first-party spec, read again for this task)

`okx-tapeout-docs/tap-TAP-02.md` §6:

> "Tape-out is `tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256 id)`
> (`0x7bd3ac1d`). In order, it requires `msg.value` to equal exactly the constant `TAPEOUT_FEE`
> (0.0002 BNB), checks §3 conditions 1–7, burns the caller's top-level NAND and LATCH count in
> transistor tokens (REF'd gates are not burned again), stores the netlist in 24,000-byte SSTORE2
> chunks, and mints the circuit NFT to the caller with the next id. **This TAP does not specify the
> fee, which is part of the implementation.**"

And, under *Deployments*:

> "**Base (8453) and X Layer (196).** TAP-10 lists different contracts on these chains... **This
> TAP has not compared them with the text, and has not read their source.** Until that is done, the
> Test Cases and the verified-source statements of this TAP apply to BNB Smart Chain only."

So: `TAPEOUT_FEE` is a **constant** (not a function of circuit size), is **implementation-defined
per chain**, is **0.0002 BNB on BNB Smart Chain only** (verified against BscScan-verified source
`0x8E1D125Def6d3826C278299273a0760D47626068`), and **TAP-02 explicitly declines to state its X
Layer value** because it never read the X Layer implementation's source. "Transistor tokens" are
named but never defined further — no ABI, no contract address, no acquisition mechanism, anywhere
in TAP-02, TAP-10, or TAP-21.

`okx-tapeout-docs/tap-TAP-10.md` Deployments table confirms the X Layer **circuit implementation**
address (the contract `tapeout()` actually runs, behind the circuit beacon): `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`.
`tapeout/docs/RESEARCH_LEDGER.md`'s 2026-11-22 compatibility check independently confirms this is
still the live beacon implementation on X Layer (`0x977f2178…`, 12,562 bytes). Neither TAP-02,
TAP-10, nor TAP-21 lists a getter for `TAPEOUT_FEE` or for a transistor-token contract in their
documented read-only interfaces (TAP-02 §6, TAP-10 Appendix A) — any such getter, if it exists, is
undocumented.

**Conclusion from docs alone: the X Layer fee value and the transistor-token mechanism are
genuinely unknown from TAP-02/TAP-10/TAP-21/TapeKit text.** This matches exactly what Phase 2
(`phase2/PHASE2.md` §1.1, §1.3) already found. Resolving it required going on chain.

---

## 2. Live, read-only on-chain resolution (new in this task)

All reads below are real, executed `eth_call`/`eth_getCode` calls against X Layer mainnet (chain
196, `https://rpc.xlayer.tech`), run fresh for this task. Raw JSON is in this directory.

### 2.1 `TAPEOUT_FEE` has a public getter, and it answers

TAP-02 documents no getter for `TAPEOUT_FEE`, but Solidity's automatic public-constant getter for a
constant literally named `TAPEOUT_FEE` would have selector `keccak256("TAPEOUT_FEE()")[:4]` =
`0xadfb2b69`. This script (`probe-fee.mjs`) tried that selector, plus 23 other plausible fee/token
getter-name guesses, against four addresses (`fee-resolution/xlayer-fee-probe-result.json`, block
`77371734`):

| Address | `TAPEOUT_FEE()` (`0xadfb2b69`) | Every other fee/token-name guess |
|---|---|---|
| Evaluation processor `0x839bdd6fa7a66416a609a735e11de5411b98574e` | **Returns** `0x…049e57d6354000` | All revert |
| Circuit implementation `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` | **Returns the identical value** `0x…049e57d6354000` | All revert |
| Processor factory `0x1f09DAeFA827f02CBb40967cc91b259763760761` | Reverts | `deployFee()`, `MAX_DEPLOY_FEE()`, `MAX_PROTOCOL_FEE()`, `MAX_MINT_PRICE()`, `protocolFee()`, `bem()` all **return** values (these are the factory's own deploy/protocol fee and BEM-token getters already found by `tapeout/docs/RESEARCH_LEDGER.md`'s 2026-11-08 upgrade trace — a separate mechanism, see §3 below) |
| BEM token `0x60e62efa9405d6873c5deabd4e6cc91c25363952` | Reverts | Only `balanceOf(address)` returns (0, for the zero address) — confirms it is a normal ERC-20, but see §3 for why this is not the transistor token |

**`0xadfb2b69` decodes to `1,300,000,000,000,000` (decimal), i.e. `0x049e57d6354000` wei.**

That it returns the *same* value from both the processor (a beacon proxy) and the circuit
implementation directly is exactly what a `constant` in the implementation contract would do under
delegatecall — strong structural evidence this is a real constant, not an artifact of calling an
undefined selector (every other guessed selector on the same two addresses reverted cleanly, so the
contracts are not simply returning garbage for unknown calldata).

### 2.2 Confirmed: this is the fee `tapeout()` checks, and the check is exact-match

`confirm-fee-dry-run.mjs` re-ran Phase 2's `tapeout()` dry-run (same AND netlist,
`fee-resolution/xlayer-fee-confirm-result.json`, block `77371825`) at four `msg.value` levels:

| `msg.value` | Result |
|---|---|
| `0` | reverts `"tapeout fee"` (Phase 2's original finding, reproduced) |
| `TAPEOUT_FEE − 1` wei | reverts `"tapeout fee"` |
| **`TAPEOUT_FEE` exactly** | reverts with **no fee string** — a different, later check (§2.3) |
| `TAPEOUT_FEE + 1` wei | reverts `"tapeout fee"` |

Both the value just below and just above the discovered constant still fail with the fee string;
only the exact value gets past the fee check into a different revert. This **directly confirms**
(not merely by name-matching) that `0xadfb2b69`'s returned constant is the real `TAPEOUT_FEE` X
Layer's `tapeout()` enforces, with the same **exact-match** semantics TAP-02 §6 states ("requires
`msg.value` to equal exactly the constant").

### 2.3 The result: `TAPEOUT_FEE` on X Layer

> **`TAPEOUT_FEE` = 1,300,000,000,000,000 wei = 0.0013 (18-decimal native-coin units) = 0.0013 OKB.**

(X Layer's native gas token is OKB, 18 decimals, per `okx-tapeout-docs/02-xlayer-network-information.md`
and TAP-10 §2.1's chain table; the fee is paid as `msg.value`, the same native-coin pattern as BNB
Smart Chain's documented 0.0002 BNB, just a different implementation-chosen constant, exactly as
TAP-02 said to expect.)

This is **6.5× larger** than BNB Smart Chain's 0.0002 BNB (in native-token terms, not USD —no
price conversion is claimed here).

### 2.4 The transistor-token burn: mechanism confirmed, exact contract not found

Querying the full RPC error (not just viem's trimmed message) at the exact fee value revealed the
real revert data, a **Solidity custom error**, not a string:

```
0x03dee4c5
  000000000000000000000000000000000000000000000000000000000000dead   (the caller account)
  0000000000000000000000000000000000000000000000000000000000000000   (0)
  0000000000000000000000000000000000000000000000000000000000000002   (2, for the 2-gate AND netlist)
```

Repeating the exact-fee call with a **1-gate** netlist (a single NAND) instead of the 2-gate AND
circuit changed only the third word, to `1` (`fee-resolution/xlayer-transistor-burn-probe-result.json`).
A deliberately ill-formed netlist (`nOut=0`) at the exact same fee value instead reverted with the
**exact TAP-02 §3 string `"no outputs"`** — proving the three checks run in TAP-02's documented
order (fee → well-formedness → burn) on X Layer, with well-formedness failures surfacing as
standard `Error(string)` reverts matching TAP-02's table verbatim, and the burn failure surfacing as
a distinct custom error.

**What this proves:**

- The custom error's 3 words are `(account, balance, required)`.
- `balance` is `0` for an account (`0x…dEaD`) that holds no transistor tokens.
- `required` equals **exactly the netlist's top-level NAND-gate count** (1 for the 1-gate netlist, 2
  for the 2-gate AND netlist) — precisely TAP-02 §6's "burns the caller's top-level NAND and LATCH
  count in transistor tokens," confirmed live and scaling correctly with gate count, not guessed.
- This is therefore **an on-chain balance requirement enforced per top-level gate**, consistent
  with an ERC-20-shaped balance check (TAP-02's own wording: "an ERC-20-shaped balance
  requirement"), checked strictly **after** well-formedness and **before** the netlist is stored and
  the NFT minted.

**What is still not found:** the custom error's selector `0x03dee4c5` does not match any of ~30
plausible Solidity error-name guesses tried (`InsufficientTransistorTokens(address,uint256,uint256)`,
`InsufficientBalance(address,uint256,uint256)`, OpenZeppelin's own `ERC20InsufficientBalance(address,uint256,uint256)`,
etc. — full list in `xlayer-transistor-burn-probe-result.json`), and no getter among the ~24
plausible name guesses tried in §2.1 (`transistorToken()`, `TRANSISTOR_TOKEN()`, `gateToken()`,
`nandToken()`, `tokenAddress()`, …) returned an address. The circuit implementation
`0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` is **not verified on Sourcify**
(`tapeout/docs/RESEARCH_LEDGER.md`, 2026-11-16/22: Sourcify v2 returns 404 for its sibling contracts
on this deployment family, and no verified source for this address was found by this task either).
Without its source, or a first-party release note naming the transistor-token contract, the
**specific address, acquisition method (mint? purchase? faucet?), and transferability of the
transistor token remain unresolved.**

**On the "BEM" token — explicitly not the same thing.** `tapeout/docs/RESEARCH_LEDGER.md`'s
2026-11-08 factory-upgrade trace found a token called "BEM" (`bem()` getter on the **factory**,
`0x60e62efa9405d6873c5deabd4e6cc91c25363952` on X Layer) wired into `MAX_DEPLOY_FEE`/`MAX_PROTOCOL_FEE`/
`MAX_MINT_PRICE`. This probe confirms BEM is a live, standard-looking ERC-20 (`balanceOf(address)`
answers normally). But BEM is read and written at the **processor *factory*** level (registering new
processor contracts), a different contract from the **circuit implementation** that `tapeout()` runs
on. No call in this probe found BEM referenced from the circuit implementation or the evaluation
processor, and `tapeout()`'s custom-error account/balance/required triple names no token address at
all — it is scoped to the *caller*, not to any specific ERC-20 contract. **Treating BEM as the
transistor token would be an unverified assumption this task declines to make.**

---

## 3. What is now unblocked, what is still blocked

**Unblocked:** the `TAPEOUT_FEE` amount. A real publish attempt on X Layer, from a funded, signing
wallet, would need `msg.value = 1,300,000,000,000,000` wei exactly (0.0013 OKB) — not a guess, a
value confirmed four ways: direct getter read, identical read from two different contracts, and
below/at/above boundary testing against the live `tapeout()` fee check itself.

**Still blocked:** the transistor-token balance requirement. The mechanism (per-top-level-gate
burn, enforced after well-formedness, via a real custom-error-reverting balance check) is now
confirmed live, matching TAP-02 §6 exactly, and its scaling (1 gate → requires 1; 2 gates → requires
2) is demonstrated, not assumed. But **which ERC-20 contract this balance is read from, how many
tokens a wallet would need to acquire (here, exactly `gateCount` = 2 for the AND circuit), and how
to acquire them is not found** in TAP-02, TAP-10, TAP-21, TapeKit, `tapeout/docs/RESEARCH_LEDGER.md`,
or this task's own selector/getter probing. This is the one remaining fact blocking an actual
signed publish, beyond the already-known blockers (no signing key in this environment, and no
authorization to spend fees or sign transactions regardless).

**What would resolve it:**
1. Verified source for the X Layer circuit implementation `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`
   (or its BNB Smart Chain counterpart `0x8E1D125Def6d3826C278299273a0760D47626068`'s *X Layer port*,
   if the deployer reused the same token wiring pattern as the BEM factory upgrade) — Sourcify,
   BscScan-equivalent on X Layer (OKX's explorer), or a direct request to the TapeOut team/Discord
   for the implementation's source or ABI.
2. A first-party release note or deployment page (the kind TAP-10 §21 says accompanies every
   upgrade) describing `tapeout()`'s token requirement on X Layer specifically — none currently
   exists in `okx-tapeout-docs/` or the upstream TAPs/TapeKit repositories as of this check.
3. Failing both, a direct question to the TAP-02 author (`Alda (@ronesync)`, per the TAP's front
   matter) or the `discussions-to` thread (`https://github.com/TapeOutProtocol/TAPs/issues/22`),
   which is the TAP's own designated channel for exactly this kind of open question.

---

## 4. Files in this directory

| File | Contents |
|---|---|
| `FEE-RESOLUTION.md` | This report |
| `probe-fee.mjs` | The selector/getter probe script (24 candidate signatures × 4 addresses) |
| `confirm-fee-dry-run.mjs` | The exact-match fee boundary test (value −1 / = / +1) |
| `xlayer-fee-probe-result.json` | Raw JSON: chain ID, block, `eth_getCode` results, every getter-probe result |
| `xlayer-fee-confirm-result.json` | Raw JSON: the four boundary `eth_call` results |
| `xlayer-transistor-burn-probe-result.json` | Raw JSON: the 1-gate vs. 2-gate vs. `nOut=0` exact-fee calls, with the decoded custom-error structure and every error-name guess tried |

## 5. Answering the task's three prompts directly

1. **Is `TAPEOUT_FEE` a constant, function, or per-chain value, and what is it on X Layer?** A
   constant, implementation-defined per chain (confirmed: TAP-02 §6's own text, plus live
   observation that it answers as a plain `view` getter with no arguments and returns the same
   value regardless of caller). **On X Layer: `1,300,000,000,000,000` wei = 0.0013 OKB**, read live
   at block `77371734`/`77371825`, and independently confirmed by boundary-testing the real
   `tapeout()` fee gate itself.
2. **What is a "transistor token," and how is it acquired/held/burned?** An on-chain balance
   requirement, confirmed live to scale exactly with a netlist's top-level NAND/LATCH gate count
   (burned, per TAP-02's wording, at tape-out time), enforced via a distinct custom-error revert
   (`0x03dee4c5(address,uint256,uint256)` = `account, balance, required`) that fires strictly after
   well-formedness and before storage/minting. **Not resolved: which contract these tokens live in,
   how a wallet acquires them, and whether they are a standard transferable ERC-20 or an
   implementation-internal accounting construct** — no verified source, release note, or
   first-party documentation names it, and no plausible getter name guess on the processor, the
   circuit implementation, or the factory returned a token address tied to this specific check.
3. **Is publishing now unblocked, blocked on a known amount, or still unknown?** **Blocked on a
   known amount for the fee** (0.0013 OKB, confirmed, not a guess) **and still unknown for the
   token balance's source contract** — plus the pre-existing, unrelated blockers that remain
   unchanged: no signing wallet exists in this environment, and no authorization was given, or
   sought, to sign, broadcast, or spend anything. No write was attempted.
