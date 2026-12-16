import { CustomDecorator, SetMetadata } from "@nestjs/common";

export const PUBLIC_ROUTE_METADATA_KEY = "nuweraa:isPublic" as const;

/**
 * Marks an explicitly allowlisted route/controller as public (`nuweraa:isPublic = true`).
 * Governed by the Ring-0 `ALLOWED_PUBLIC_CONTROLLERS` allowlist in `scripts/verify-security-policy.mjs` (`D-055`).
 */
export const Public = (): CustomDecorator<string> =>
  SetMetadata(PUBLIC_ROUTE_METADATA_KEY, true);
