import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isBlockedNetworkAddress } from "@nuweraa/shared";

export type NetworkTargetErrorCode = "CONFIGURATION_ERROR" | "NETWORK_BLOCKED" | "DNS_FAILED";

export class NetworkTargetError extends Error {
  constructor(
    public readonly code: NetworkTargetErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "NetworkTargetError";
  }
}

export interface ResolvedNetworkTarget {
  readonly address: string;
  readonly family: 4 | 6;
}

export type LookupAll = (
  hostname: string,
  options: { readonly all: true; readonly verbatim: boolean },
) => Promise<Array<{ readonly address: string; readonly family: number }>>;

/**
 * Resolves a hostname and fails closed if any resolved address is loopback,
 * private, link-local, reserved or otherwise blocked by the shared guard.
 * Literal IP addresses are validated directly; DNS names are checked after
 * resolution so valid public hostnames are not rejected as non-IP strings.
 */
export async function resolveAllowedNetworkTarget(
  host: string,
  lookupFn: LookupAll = dnsLookup as LookupAll,
): Promise<ResolvedNetworkTarget> {
  const trimmed = host.trim().replace(/^\[|\]$/g, "");
  if (!trimmed) {
    throw new NetworkTargetError("CONFIGURATION_ERROR", "A target host is required.");
  }

  const literalFamily = isIP(trimmed);
  if (literalFamily !== 0) {
    if (isBlockedNetworkAddress(trimmed)) {
      throw new NetworkTargetError("NETWORK_BLOCKED", "Target resolves to a blocked network address.");
    }
    return { address: trimmed, family: literalFamily === 6 ? 6 : 4 };
  }

  let resolved: Array<{ readonly address: string; readonly family: number }>;
  try {
    resolved = await lookupFn(trimmed, { all: true, verbatim: true });
  } catch {
    throw new NetworkTargetError("DNS_FAILED", "Target host could not be resolved.");
  }
  if (resolved.length === 0) {
    throw new NetworkTargetError("DNS_FAILED", "Target host did not resolve to an address.");
  }
  for (const entry of resolved) {
    if (isBlockedNetworkAddress(entry.address)) {
      throw new NetworkTargetError("NETWORK_BLOCKED", "Target resolves to a blocked network address.");
    }
  }
  const preferred = resolved.find((entry) => entry.family === 4) ?? resolved[0]!;
  return {
    address: preferred.address,
    family: preferred.family === 6 ? 6 : 4,
  };
}
