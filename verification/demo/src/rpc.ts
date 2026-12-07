// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * Read-only JSON-RPC over HTTPS. Only the methods in READ_ONLY_METHODS are ever sent. Any other method throws before a
 * request is made. The module has no key, no transaction builder, and no send method.
 *
 * Endpoints are tried in order. A transport failure (network error, timeout, HTTP error, or invalid JSON) moves on to
 * the next endpoint. A JSON-RPC error from a node does not, because the node answered.
 */
export const READ_ONLY_METHODS = [
  "eth_chainId",
  "eth_blockNumber",
  "eth_getBlockByNumber",
  "eth_getCode",
  "eth_getStorageAt",
  "eth_call"
] as const;

export type ReadOnlyMethod = (typeof READ_ONLY_METHODS)[number];

export function isReadOnlyMethod(method: string): method is ReadOnlyMethod {
  return (READ_ONLY_METHODS as readonly string[]).includes(method);
}

/** One request to one endpoint. The host is kept, never the path or query. */
export interface RpcAttempt {
  readonly host: string;
  readonly method: string;
  readonly outcome: "OK" | "TRANSPORT_ERROR" | "RPC_ERROR";
  readonly detail: string;
}

export interface ReadOnlyRpc {
  request(method: string, params: readonly unknown[]): Promise<unknown>;
  readonly hosts: readonly string[];
  readonly attempts: readonly RpcAttempt[];
}

export interface ReadOnlyRpcOptions {
  readonly endpoints: readonly string[];
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

export class MethodRefusedError extends Error {
  readonly method: string;

  constructor(method: string) {
    super(`method refused: ${method} is not a read-only method`);
    this.name = "MethodRefusedError";
    this.method = method;
  }
}

/** Every endpoint failed at the transport level. */
export class RpcUnavailableError extends Error {
  readonly method: string;

  constructor(method: string) {
    super(`no endpoint answered ${method}`);
    this.name = "RpcUnavailableError";
    this.method = method;
  }
}

/** A node answered with a JSON-RPC error. Only the numeric code is kept, because messages can echo provider text. */
export class RpcError extends Error {
  readonly method: string;
  readonly code: number;

  constructor(method: string, code: number) {
    super(`node returned JSON-RPC error ${code} for ${method}`);
    this.name = "RpcError";
    this.method = method;
    this.code = code;
  }
}

interface Target {
  readonly url: string;
  readonly host: string;
}

type SendResult =
  | { readonly kind: "ok"; readonly result: unknown }
  | { readonly kind: "transport"; readonly detail: string }
  | { readonly kind: "rpc"; readonly code: number };

export function createReadOnlyRpc(options: ReadOnlyRpcOptions): ReadOnlyRpc {
  if (options.endpoints.length === 0) {
    throw new Error("at least one endpoint is required");
  }
  const targets = options.endpoints.map(toTarget);
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const attempts: RpcAttempt[] = [];
  let nextId = 1;

  return {
    hosts: targets.map((target) => target.host),
    attempts,
    async request(method, params) {
      if (!isReadOnlyMethod(method)) {
        throw new MethodRefusedError(method);
      }
      const body = JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params });
      for (const target of targets) {
        const sent = await send(fetchImpl, target.url, body, timeoutMs);
        if (sent.kind === "ok") {
          attempts.push({ host: target.host, method, outcome: "OK", detail: "result" });
          return sent.result;
        }
        if (sent.kind === "rpc") {
          attempts.push({ host: target.host, method, outcome: "RPC_ERROR", detail: `code ${sent.code}` });
          throw new RpcError(method, sent.code);
        }
        attempts.push({ host: target.host, method, outcome: "TRANSPORT_ERROR", detail: sent.detail });
      }
      throw new RpcUnavailableError(method);
    }
  };
}

function toTarget(endpoint: string): Target {
  const parsed = new URL(endpoint);
  if (parsed.protocol !== "https:") {
    throw new Error("endpoints must use https");
  }
  return { url: parsed.toString(), host: parsed.host };
}

export function isReadOnlyHost(host: string): boolean {
  return host.length > 0 && !host.includes("/");
}

async function send(fetchImpl: typeof fetch, url: string, body: string, timeoutMs: number): Promise<SendResult> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body,
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    return { kind: "transport", detail: describeFailure(error) };
  }
  if (!response.ok) {
    return { kind: "transport", detail: `HTTP ${response.status}` };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    return { kind: "transport", detail: describeFailure(error) };
  }
  return interpret(payload);
}

function interpret(payload: unknown): SendResult {
  if (typeof payload !== "object" || payload === null) {
    return { kind: "transport", detail: "INVALID_JSON" };
  }
  if ("error" in payload && typeof payload.error === "object" && payload.error !== null) {
    const code = "code" in payload.error && typeof payload.error.code === "number" ? payload.error.code : Number.NaN;
    return { kind: "rpc", code };
  }
  if ("result" in payload) {
    return { kind: "ok", result: payload.result };
  }
  return { kind: "transport", detail: "NO_RESULT" };
}

function describeFailure(error: unknown): string {
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return "TIMEOUT";
  }
  return "NETWORK_ERROR";
}
