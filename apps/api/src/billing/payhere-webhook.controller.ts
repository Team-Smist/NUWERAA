import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { Public } from "../auth";
import {
  BillingService,
  type PayHereWebhookPayload,
  type PayHereWebhookProcessResult,
} from "./billing.service";

/**
 * Public PayHere Webhook Receiver (`D-038`–`D-041`, `D-055`, `D-057`).
 *
 * Security invariants:
 * - Listed in Ring-0 `@Public()` controller allowlist (`scripts/verify-security-policy.mjs`).
 * - Authentic authority comes solely from timing-safe MD5 signature verification against
 *   env-managed `PAYHERE_MERCHANT_ID` and `PAYHERE_MERCHANT_SECRET`.
 * - Fails closed with `503 Service Unavailable` when PayHere credentials are absent (`D-057`).
 * - Never logs raw secrets or payment payloads.
 * - Never mutates `Tenant.lifecycleState` (`D-10`).
 */
@Public()
@Controller("webhooks/payhere")
export class PayHereWebhookController {
  constructor(private readonly billingService: BillingService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  public async handleWebhook(
    @Body() payload: PayHereWebhookPayload,
  ): Promise<PayHereWebhookProcessResult> {
    return this.billingService.processPayHereWebhook(payload);
  }
}
