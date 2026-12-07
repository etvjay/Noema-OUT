# Token Chase: the contract `tapeout()` burns "transistor tokens" against

**Chain:** X Layer, chain id 196
**Scope constraints honored:** no files touched under `tapeout/`, `noema-private/`, `okx-tapeout-docs/`; no commits; no signing/broadcast/deploy; only `eth_call` (including `eth_call` with `stateDiff` overrides — still a read-only simulation, nothing broadcast), `eth_getCode`, `eth_getStorageAt`, `eth_getLogs`.

## Answer

**Identified.** The "transistor token" is the **`Transistors` contract**, an **ERC-1155** semi-fungible-token ledger (OpenZeppelin v5 `ERC1155Upgradeable`), reached via a beacon proxy at:

```
0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D   (X Layer, chain 196) — proxy, this is "the token contract"
  beacon:          0x1059ad62cabb6a6925bb65aa617300556c60a51b
  implementation:  0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b
```

`tapeout()` burns **token id `0`** of this contract from `msg.sender`, where the required amount equals the top-level gate count of the submitted netlist. This is not an ERC-20 at all — it's a custom-named, per-account, per-gate-type ERC-1155 balance, and "balance"/"required" in the custom error are literally `ERC1155InsufficientBalance(address,uint256,uint256,uint256)`'s `sender/balance/needed/tokenId` fields (tokenId happens to be 0 for the gate type that `tapeout()` checks).

## §1 — Known facts about `0x03dee4c5(address,uint256,uint256)` restated and corrected

Carried over from `phase2/fee-resolution/FEE-RESOLUTION.md`, plus one correction made this session:

- `TAPEOUT_FEE` on X Layer = 1,300,000,000,000,000 wei (0.0013 OKB), selector `0xadfb2b69`.
- Paying exactly that fee moves `tapeout()`'s revert from the string `"tapeout fee"` to a custom error at selector `0x03dee4c5`.
- **Correction:** the error actually carries **4 words**, not 3. 4byte.directory identifies the selector as `ERC1155InsufficientBalance(address sender, uint256 balance, uint256 needed, uint256 tokenId)`. The earlier session's dry runs truncated/ignored the trailing `tokenId` word (which is `0` for the AND/gate netlists tested, so it was easy to miss). Confirmed this session with full 4-word decode:
  `0x03dee4c5` `000...dead` (sender) `000...0` (balance) `000...2` (needed, = gate count of the 2-gate AND netlist) `000...0` (tokenId = 0).
- `balance` is always `0` for probe account `0x000000000000000000000000000000000000dEaD`; `needed` scales exactly with top-level gate count (1 for a 1-gate netlist, 2 for the 2-gate AND netlist) — reconfirmed.
- The error is **not declared in `Circuits.sol`'s own ABI** (confirmed from the verified BNB ABI — it only declares ERC-721 and initializer errors). It is thrown inside the external `Transistors` contract and bubbled up raw through a low-level `.call()` from `Circuits.sol`, which is why it never appeared as a named error anywhere in the circuit/processor contracts' own source or ABI.

## §2 — Angles investigated, in order, with results

### (a) Bytecode / storage analysis of the circuit implementation
Script: `bytecode-scan.mjs` → `bytecode-scan-result.json`; follow-up `verify-candidate-addresses.mjs`.
- Scanned circuit implementation, beacon, evaluation processor, processor factory for PUSH20/PUSH4/PUSH32 literals.
- Found embedded address `0xebecedea36e598b64e17f8d519eb77441c539f76` (3×) and `0x14d4d513d4914c97d5d492551157d19052531151` (1×). Both initially looked like candidate token addresses but `eth_getCode` showed **no deployed code** at either — ruled out as live contracts.
- **Resolved this session** via the BNB verified source: `0xebecedea...` is a hardcoded **fee-sweep destination** used inside `sweepFees()` (a raw `.call{value: selfbalance()}()`), confirmed live on X Layer as the return value of `TREASURY()` (`0xEBeceDeA36e598b64E17f8d519EB77441C539F76` — same address, just checksummed). It is the **fee treasury**, unrelated to the transistor token. `0x14d4d513...` turned out to be bytes of an embedded revert string (`"REF size"`-style constant), a false positive from opcode-unaligned scanning, as suspected.
- This angle correctly found `balanceOf`/`transferFrom`/`approve`/`Transfer`-topic selectors in the circuit implementation, but these turned out to belong to the implementation's **own** ERC-721 circuit-NFT interface, not a reference to an external token — a red herring angle (a) could not resolve on its own.

### (b) Log search for tapeout/burn/Transfer events
Script: `find-mint-logs.mjs` → mostly RPC range-limit errors.
- `rpc.xlayer.tech`, `xlayerrpc.okx.com`, `xlayer.drpc.org` all reject `eth_getLogs` windows above roughly 100 blocks — scanning ~77M blocks in 100-block windows was impractical.
- Pivoted to OKX's web3 explorer and direct `eth_getTransactionReceipt` pulls. The evaluation processor and circuit implementation show no indexed transaction history in the explorer. The **processor factory** does, via its `createCPU` calls.
- Pulling one `createCPU` receipt directly (tx `0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79`, block `77363383`) showed an ERC-20 `Transfer` from the **BEM token** (`0x60e62efa9405d6873c5deabd4e6cc91c25363952`) for `10,000,000` base units — this matched `MAX_DEPLOY_FEE()` exactly, i.e. BEM is a **deploy-fee token at `createCPU` time**, charged to a treasury, unrelated to `tapeout()`'s burn. This is the piece of evidence that originally led the prior session to suspect (and then needed to re-verify) BEM.

### (c) First-party sources — the resolving angle
- `tapeout/docs/RESEARCH_LEDGER.md` and `TAP-02.md` point at a verified, MIT-style contract family shared across chains. Fetched the **verified source** of BNB Smart Chain's circuit implementation, `Circuits`, at `0x8E1D125Def6d3826C278299273a0760D47626068` (`https://bscscan.com/address/0x8E1D125Def6d3826C278299273a0760D47626068#code`, fetched 2026-12-01, exact-match verified, solc `0.8.24`, cancun EVM).
- The verified ABI revealed **real, not-previously-guessed function names**: `transistors() -> address`, `transistorsContract() -> contract Transistors`, `TREASURY() -> address`, `factory() -> address`, and `initialize(string,string,address transistors_,address factory_)`. The source-file tree lists `src/Circuits.sol`, **`src/Transistors.sol`**, `src/interfaces/ICPU.sol`, `src/.../NetlistVM.sol`, `src/.../SSTORE2.sol`, plus OpenZeppelin upgradeable imports for **both** `ERC721Upgradeable` and `ERC1155Upgradeable` (the latter import is for `Transistors.sol`, bundled in the same Solidity Standard JSON input, not for `Circuits.sol` itself).
- None of the ~30 names guessed in the prior session's fee-resolution work (`transistorToken()`, `TRANSISTOR_TOKEN()`, `gateToken()`, etc.) included the actual name, `transistors()` — it was a plural noun used as a bare getter, not a "...Token()" pattern.
- Calling `transistors()`/`transistorsContract()` live on X Layer's **evaluation processor** (`0x839bdd6fa7a66416a609a735e11de5411b98574e`) returned `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D` for both (script `transistors-getter-probe.mjs` → `transistors-getter-probe-result.json`). Calling the same selectors directly on the **circuit implementation** logic contract (not through its beacon proxy) returned all zeros — expected, since an implementation contract's own storage is never initialized (only proxy storage is), which also explains why the bytecode scan in angle (a) could only find the *name()*-style function selectors but not a live address: the implementation itself holds no state.
- `TREASURY()` on X Layer returned `0xEBeceDeA36e598b64E17f8d519EB77441C539F76` — matching the angle-(a) bytecode literal exactly, confirming that was the treasury/fee-sweep address, not a token.
- The returned `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D` also matched **storage slot 0** of the evaluation processor contract itself, found via a direct `eth_getStorageAt` dump during the (then-unresolved) "internal processor storage" side-thread from earlier in this session — that thread is now fully resolved: slot 0 is the cached `Transistors` address, not an unrelated beacon.
- Looked up the three call selectors Circuits.sol uses against `Transistors` (visible in BNB's decompiled runtime bytecode) in the public 4byte.directory signature database:
  - `0x124d91e5` → **`burnFrom(address,uint256,uint256)`** — the burn call `tapeout()` makes (account, id, amount — or account, amount, id; argument order confirmed indirectly via the state-override test below, see §3).
  - `0x03dee4c5` → **`ERC1155InsufficientBalance(address,uint256,uint256,uint256)`** — matches exactly.
  - `0x15f47f4f`, `0x3bcce6c9` — not in the public 4byte database (custom/unregistered names); used by `Circuits.sol` for other Transistors calls (likely a quote/view helper and balance query used elsewhere in the contract, e.g. inside `sweepFees()`/accounting paths); not needed to answer the task.
- `src/Transistors.sol`'s full text was not fetched (BscScan's file tree only exposed filenames through the automated fetch, not per-file content for a second click), but it was not needed: the live interface, ABI, selector lookups, and state-override test below fully pin down the mechanism independent of the source text.

### (d) Cross-chain comparison (BNB)
- BNB's `Circuits` implementation, called directly, also returns `transistors() == 0x0` (uninitialized implementation storage, as expected).
- Called `transistors()` through one of BNB's live proxy instances (`0x09a92833377d742464895cC6A819E4c418D69029`, taken from BscScan's "proxy contracts using this implementation" list) and got a **different**, BNB-specific address: `0x8a2634d845787447e89ec973a2d6c27a28fe697b`.
- Conclusion: `Transistors` is deployed **per chain** (same pattern already established for BEM and the processor factory) — the X Layer transistor token is `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`, distinct from BNB's `0x8a2634d845787447e89ec973a2d6c27a28fe697b`. Both chains share the same `Circuits.sol`/`Transistors.sol` contract family and call pattern.

### (e) BEM re-verification with on-chain reads
Scripts: `bem-override-test-raw.mjs`, `verify-override-mechanism.mjs`.
- Built a 25-slot `mapping(address=>uint256)` state-override sweep (`eth_call` + `stateDiff`) against BEM (`0x60e62efa9405d6873c5deabd4e6cc91c25363952`) for the probe account, re-running the exact-fee `tapeout()` dry run after each override. **All 25 overrides produced the identical baseline custom-error payload** — no effect.
- Verified the override mechanism itself works: the same 25-slot sweep applied to BEM's own `balanceOf()` call (not through `tapeout()`) found BEM's real mapping slot is **slot 5** (baseline `88,100,000` = 0.881 BEM for the dead probe address, correctly overridden to `1,000,000` only at slot 5, unchanged at all other 24 slots).
- **BEM is conclusively ruled out**: the dead probe address already holds a nonzero BEM balance (0.881 BEM), yet `tapeout()`'s custom error reports `balance = 0` for that same address — a direct contradiction if BEM were the burned token. This matches the earlier finding in angle (b): BEM is the `createCPU` deploy-fee token, unrelated to `tapeout()`'s burn.

## §3 — Three-way verification of the identified contract

All three checks below are against `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D` on X Layer. Scripts: `transistors-getter-probe.mjs`, `transistors-final-verify.mjs`.

**1. Token shape.** Not ERC-20 (`balanceOf(address)`, `name()`, `symbol()`, `decimals()`, `totalSupply()` all revert when called with the single-arg ERC-20 signatures). It is **ERC-1155**:
   - `supportsInterface(0xd9b67a26)` (`IERC1155`) → `true`.
   - `balanceOf(address,uint256)` (the 2-arg ERC-1155 signature) → succeeds.
   - `uri(uint256)` → succeeds (returns an empty/placeholder URI string for id 0 at the time of the probe).

**2. Plausible `balanceOf`.** `balanceOf(0x...dEaD, id)` for `id = 0,1,2,3` all return **exactly `0`** — matching the `balance` word (`0`) reported by `tapeout()`'s custom error for that same account, exactly.

**3. State-override proof that `tapeout()` reads from *this* contract.** Using the real OZ v5 ERC-7201 namespaced storage slot for `ERC1155Upgradeable`'s `_balances[id][account]` mapping (`keccak256("openzeppelin.storage.ERC1155") - 1`, masked, then double-keyed by `id` then `account`):
   - Baseline dry run (no override, exact fee paid, 2-gate AND netlist, caller = `0x...dEaD`): reverts with
     `0x03dee4c5 (sender=0x...dead, balance=0, needed=2, tokenId=0)`.
   - Overriding the computed storage slot for **`id = 0`, account = dead** to `1,000,000`: **`tapeout()` succeeds**, returning `circuitId = 107` (`0x6b`) — no revert.
   - Overriding the same slot pattern for `id = 1` or `id = 2` instead: **no effect**, still reverts with the identical baseline error.
   - Sanity check: the same slot-0 and slot-1 overrides were independently confirmed to correctly move `balanceOf(dead, id)` from `0` to `1,000,000` when read directly (not through `tapeout()`), proving the override targets the real storage, not a coincidence.

   This is as close to a definitive proof as a read-only `eth_call` can give: the *only* storage location that changes `tapeout()`'s pass/fail outcome, among the ones tested, is `Transistors`'s own `id=0` balance for the calling account.

All override-based tests above are **simulated via `eth_call` `stateDiff`** — nothing was signed or broadcast; they are presented as hypothetical-state evidence, distinct from the plain on-chain reads (addresses, selectors, interface checks) used elsewhere in this report.

## Bottom line

| Question | Answer |
|---|---|
| Contract `tapeout()` burns from | `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D` (X Layer), an ERC-1155 proxy named `Transistors` |
| Underlying beacon / implementation | beacon `0x1059ad62cabb6a6925bb65aa617300556c60a51b` → impl `0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b` |
| Token "id" burned | `0` |
| Burn call | `Transistors.burnFrom(address account, uint256 id, uint256 amount)` selector `0x124d91e5`, called via low-level `.call()` from `Circuits.sol`'s `tapeout()` |
| Getter to find it on any deployment | `transistors()` / `transistorsContract()` on the circuit proxy/evaluation processor (selectors `0x6fbd1719` / `0x36e07b61`) |
| BNB equivalent (different per-chain address) | `0x8a2634d845787447e89ec973a2d6c27a28fe697b` |
| BEM token's actual role | unrelated `createCPU` deploy-fee token (ERC-20), charged at circuit-deployment time, not at `tapeout()` |

## Evidence files in this directory

- `bytecode-scan.mjs` / `bytecode-scan-result.json` — PUSH20/PUSH4/PUSH32 literal scan of circuit/beacon/processor/factory bytecode.
- `verify-candidate-addresses.mjs` / `verify-candidate-addresses-result.json` — ruled out the two bytecode-embedded address-looking literals as non-contracts.
- `find-mint-logs.mjs` / `find-mint-logs-result.json` — RPC log-range-limit findings.
- `bem-override-test.mjs`, `bem-override-test-result.json`, `bem-override-test-raw.mjs`, `bem-override-test-raw-result.json` — BEM 25-slot override sweep against `tapeout()`, all negative.
- `verify-override-mechanism.mjs` / `verify-override-mechanism-result.json` — proves the override technique works and finds BEM's real balance slot (5).
- `processor-storage-override-test.mjs` / `processor-storage-override-test-result.json` — internal-processor-storage hypothesis, negative for slots 0–40 (later resolved: slot 0 is the cached `Transistors` proxy address, confirmed via `transistors()`).
- `transistors-getter-probe.mjs` / `transistors-getter-probe-result.json` — live `transistors()`/`transistorsContract()`/`TREASURY()`/`factory()` calls on X Layer, the breakthrough read.
- `transistors-final-verify.mjs` / `transistors-final-verify-result.json` — the 3-way verification: ERC-1155 shape, `balanceOf` match, and the storage-override proof.

## Sources cited

- `phase2/fee-resolution/FEE-RESOLUTION.md` (prior session, fee + custom-error facts).
- `tapeout/docs/RESEARCH_LEDGER.md`, `TAP-02.md`, `TAP-10.md`, `TAP-21.md` (read-only, not modified).
- BscScan verified source + ABI for `Circuits` on BNB Smart Chain: `https://bscscan.com/address/0x8E1D125Def6d3826C278299273a0760D47626068#code` (fetched 2026-12-01; Exact Match, solc 0.8.24+commit.e11b9ed9, optimizer 200 runs, cancun EVM).
- 4byte.directory public signature database, for selectors `0x124d91e5`, `0x03dee4c5`, `0x01a83514` (fetched 2026-12-01).
- Live `eth_call`/`eth_getCode`/`eth_getStorageAt` reads against `rpc.xlayer.tech` (X Layer, chain 196) and `bsc-dataseed.binance.org` (BNB Smart Chain, chain 56), 2026-12-01.
