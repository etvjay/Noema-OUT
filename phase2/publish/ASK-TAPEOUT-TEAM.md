# Ask to TapeOut team — 2x Transistors id 0 on X Layer

## Draft message (copy / send as-is, or adapt)

Subject: Request for 2x Transistors id 0 on X Layer to publish a TapeOut Accelerate circuit

Hi TapeOut team,

I'm building for TapeOut Accelerate on X Layer (chain 196), re-creating Noema natively in TapeOut terms — a mandate-eligibility circuit for a custodied bond Economic Object.

I have a 2-NAND AND circuit ready to publish via tapeout(), and I've verified it end-to-end in a read-only dry run: fee is 0.0013 OKB exact, and it would return circuitId 107.

I'm blocked on the burn: tapeout() burns Transistors token id 0, one per top-level gate, so I need exactly 2. Minting is capped out on X Layer — supplyCap() = minted() = 100,000 — so a mint reverts "supply cap".

Could you transfer 2x Transistors id 0 to my publishing wallet?

- Transistors contract (ERC-1155): 0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D
- Publishing wallet: 0xD8E03769d8620af7a11f485C48FC076Fc15cbf46
- Call: safeTransferFrom(<holder>, 0xD8E03769d8620af7a11f485C48FC076Fc15cbf46, 0, 2, 0x)

The wallet already holds 0.0025 OKB for the 0.0013 OKB fee plus gas. Happy to pay the 0.00066 OKB mint price if a new mint batch opens, or whatever you charge for the transfer.

Thanks,
Jason — Noema on TapeOut, TapeOut Accelerate

## Facts behind the ask

- TAPEOUT_FEE on X Layer: 1,300,000,000,000,000 wei = 0.0013 OKB, confirmed live
- Transistors: ERC-1155, beacon proxy 0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D, burn via burnFrom, token id 0, amount = top-level gate count (2 for our AND)
- Deployer 0x571d447f4f24688ec35ccf07f1d6993655f6af15 holds 99,989 id-0 at block 77,374,023
- Netlist: 0x0000000200000300000004000004, nIn=2, nOut=1, processor 0x839bdd6fa7a66416a609a735e11de5411b98574e, expected circuitId 107
