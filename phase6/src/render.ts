// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { ReadOnlyReceipt } from "./xlayer-readonly";

export function renderLiveSection(receipt: ReadOnlyReceipt): string {
  const blocks =
    receipt.blocks.before !== null && receipt.blocks.after !== null
      ? `blocks ${receipt.blocks.before} to ${receipt.blocks.after}`
      : "blocks not read";
  const chainTime = receipt.blocks.timestampUtc === null ? "" : ` (chain time ${receipt.blocks.timestampUtc})`;
  const lines = [
    `    observed ${receipt.observedAtUtc}, ${blocks}${chainTime}, reads at ${receipt.readTag}`,
    `    endpoints: ${summarizeEndpoints(receipt)}`
  ];
  for (const check of receipt.checks) {
    const reason = check.reason === null ? "" : ` [${check.reason}]`;
    lines.push(`    [${check.status}] ${check.id}: observed ${check.observed}; recorded ${check.recorded}${reason}`);
  }
  lines.push(`    overall: ${receipt.overall}`);
  return lines.join("\n");
}

function summarizeEndpoints(receipt: ReadOnlyReceipt): string {
  return receipt.endpointHosts
    .map((host) => {
      const mine = receipt.endpointAttempts.filter((attempt) => attempt.host === host);
      if (mine.length === 0) {
        return `${host} not used`;
      }
      const ok = mine.filter((attempt) => attempt.outcome === "OK").length;
      return `${host} ${ok} ok, ${mine.length - ok} failed`;
    })
    .join("; ");
}
