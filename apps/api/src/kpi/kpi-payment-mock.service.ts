import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { KPIObservationInput } from './kpi.types';

export interface PayHereWebhookEvent {
  merchant_id: string;
  order_id: string;
  payment_id: string;
  payhere_amount: number;
  payhere_currency: string;
  status_code: number | string; // 2: SUCCESS, 0: PENDING, -1: CANCELED, -2: FAILED, -3: CHARGEDBACK
  md5sig: string;
  custom_1?: string; // tenantId
  custom_2?: string; // subscriptionId
  timestamp?: string; // ISO 8601
}

export interface PaymentAttemptFact {
  id: string;
  subscriptionId: string;
  attemptNo: number;
  amount: number;
  status: 'SUCCEEDED' | 'FAILED';
  occurredAt: Date;
}

export interface SubscriptionFact {
  id: string;
  tenantId: string;
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELED';
  startedAt: Date;
  trialEndsAt?: Date | null;
  gracePeriodEndsAt?: Date | null;
}

export interface WebhookProcessingResult {
  isProcessed: boolean;
  isDuplicate: boolean;
  isOutOfOrder: boolean;
  isValidSignature: boolean;
  reason?: string;
}

/**
 * @TestOnlyMock
 * DISCLAIMER:
 * This service is strictly intended for local mock and unit test environments.
 * The in-memory deduplication data structures (`processedPaymentIds` Set and `orderTerminalStates` Map)
 * do NOT persist across application restarts, do NOT synchronize across distributed cluster nodes,
 * and MUST NOT be used as an authoritative production idempotency store.
 * Production payment and webhook processing must strictly rely on distributed database transactions
 * and persistent storage.
 */
@Injectable()
export class KpiPaymentMockService {
  private readonly logger = new Logger(KpiPaymentMockService.name);

  constructor() {
    const allowPaymentMockInProd =
      process.env.ALLOW_KPI_PAYMENT_MOCK === 'true';

    if (process.env.NODE_ENV === 'production' && !allowPaymentMockInProd) {
      throw new Error(
        'Fatal: KpiPaymentMockService is strictly a test/mock service and MUST NOT be instantiated in production mode (NODE_ENV=production).'
      );
    }

    if (process.env.NODE_ENV === 'production' && allowPaymentMockInProd) {
      this.logger.warn(
        'ALLOW_KPI_PAYMENT_MOCK=true is enabled in production; KpiPaymentMockService is running as a temporary deploy workaround.'
      );
    }
  }

  /**
   * @TestOnlyMock
   * In-memory idempotency cache: payment_id -> processed timestamp.
   * DISCLAIMER: Strictly intended for local mock/unit test environments; not for production use.
   */
  private readonly processedPaymentIds: Set<string> = new Set<string>();

  /**
   * @TestOnlyMock
   * Track highest status seen per order_id to detect out-of-order events.
   * Order of progression: PENDING (0) -> SUCCEEDED (2) / FAILED (-2).
   * DISCLAIMER: Strictly intended for local mock/unit test environments; not for production use.
   */
  private readonly orderTerminalStates: Map<string, number> = new Map<string, number>();

  /**
   * Generates a PayHere MD5 checksum matching the canonical PayHere integration formula:
   * strtoupper(md5(merchant_id + order_id + Number(amount).toFixed(2) + currency + status_code + strtoupper(md5(merchant_secret))))
   */
  public generatePayHereChecksum(
    merchantId: string,
    orderId: string,
    amount: number,
    currency: string,
    statusCode: number | string,
    merchantSecret: string
  ): string {
    const hashedSecret = crypto
      .createHash('md5')
      .update(merchantSecret)
      .digest('hex')
      .toUpperCase();

    const formattedAmount = Number(amount).toFixed(2);
    const raw = `${merchantId}${orderId}${formattedAmount}${currency}${statusCode}${hashedSecret}`;

    return crypto
      .createHash('md5')
      .update(raw)
      .digest('hex')
      .toUpperCase();
  }

  /**
   * Verifies incoming PayHere webhook checksum using timing-safe buffer comparison.
   */
  public verifyPayHereChecksum(
    event: Pick<
      PayHereWebhookEvent,
      'merchant_id' | 'order_id' | 'payhere_amount' | 'payhere_currency' | 'status_code' | 'md5sig'
    >,
    merchantSecret: string
  ): boolean {
    if (!event.md5sig || !merchantSecret || !event.merchant_id || !event.order_id) {
      return false;
    }

    try {
      const expectedChecksum = this.generatePayHereChecksum(
        event.merchant_id,
        event.order_id,
        event.payhere_amount,
        event.payhere_currency,
        event.status_code,
        merchantSecret
      );

      const expectedBuf = Buffer.from(expectedChecksum.toUpperCase(), 'utf-8');
      const receivedBuf = Buffer.from(event.md5sig.toUpperCase(), 'utf-8');

      if (expectedBuf.length !== receivedBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(expectedBuf, receivedBuf);
    } catch {
      return false;
    }
  }

  /**
   * Generic HMAC-SHA256 signature verification for provider webhook authentication.
   */
  public verifyHmacSignature(
    payload: string,
    signature: string,
    secret: string
  ): boolean {
    if (!payload || !signature || !secret) {
      return false;
    }

    try {
      const hmac = crypto.createHmac('sha256', secret);
      hmac.update(payload);
      const expectedSignature = hmac.digest('hex');

      const sigBuf = Buffer.from(signature, 'hex');
      const expBuf = Buffer.from(expectedSignature, 'hex');

      if (sigBuf.length !== expBuf.length) {
        return false;
      }
      return crypto.timingSafeEqual(sigBuf, expBuf);
    } catch {
      return false;
    }
  }

  /**
   * Idempotently processes a payment webhook event:
   * - Validates checksum / signature.
   * - Deduplicates re-delivered webhook events (idempotency check).
   * - Identifies out-of-order events (e.g. pending notification arriving after terminal settlement).
   */
  public processWebhookEvent(
    event: PayHereWebhookEvent,
    merchantSecret: string
  ): WebhookProcessingResult {
    // 1. Signature / Checksum Validation
    const isValidSignature = this.verifyPayHereChecksum(event, merchantSecret);
    if (!isValidSignature) {
      return {
        isProcessed: false,
        isDuplicate: false,
        isOutOfOrder: false,
        isValidSignature: false,
        reason: 'Invalid PayHere MD5 signature checksum',
      };
    }

    // 2. Idempotency Check (Deduplication)
    if (this.processedPaymentIds.has(event.payment_id)) {
      return {
        isProcessed: false,
        isDuplicate: true,
        isOutOfOrder: false,
        isValidSignature: true,
        reason: `Duplicate webhook event for paymentId "${event.payment_id}" ignored`,
      };
    }

    // 3. Out-of-order check
    const statusCodeNum = Number(event.status_code);
    const existingState = this.orderTerminalStates.get(event.order_id);

    // If order was already completed (2: success) and a non-terminal status (0: pending) arrives later
    if (existingState === 2 && statusCodeNum === 0) {
      return {
        isProcessed: false,
        isDuplicate: false,
        isOutOfOrder: true,
        isValidSignature: true,
        reason: `Out-of-order event: received PENDING after order "${event.order_id}" already SUCCEEDED`,
      };
    }

    // Register event
    this.processedPaymentIds.add(event.payment_id);
    this.orderTerminalStates.set(event.order_id, statusCodeNum);

    return {
      isProcessed: true,
      isDuplicate: false,
      isOutOfOrder: false,
      isValidSignature: true,
    };
  }

  /**
   * Clears in-memory idempotency and state caches.
   */
  public resetCache(): void {
    this.processedPaymentIds.clear();
    this.orderTerminalStates.clear();
  }

  /**
   * Evaluates subscription eligibility in compliance with D-038 & D-039:
   * - 7-day free trial.
   * - 7-day payment grace period for PAST_DUE.
   * - Ineligible if PAST_DUE past grace period, CANCELED, or SUSPENDED.
   * - Member 03 provides eligibility facts to Member 01; does NOT mutate Tenant state.
   */
  public evaluateSubscriptionEligibility(
    subscription: SubscriptionFact,
    asOfDate: Date = new Date()
  ): { isEligible: boolean; reason?: string } {
    if (subscription.status === 'ACTIVE') {
      return { isEligible: true };
    }

    if (subscription.status === 'TRIALING') {
      if (
        subscription.trialEndsAt &&
        asOfDate.getTime() <= subscription.trialEndsAt.getTime()
      ) {
        return { isEligible: true, reason: 'Active 7-day trial period' };
      }
      return {
        isEligible: false,
        reason: 'Free trial period has expired without payment method conversion',
      };
    }

    if (subscription.status === 'PAST_DUE') {
      if (
        subscription.gracePeriodEndsAt &&
        asOfDate.getTime() <= subscription.gracePeriodEndsAt.getTime()
      ) {
        return {
          isEligible: true,
          reason: 'Subscription is PAST_DUE but within approved 7-day grace period',
        };
      }
      return {
        isEligible: false,
        reason: 'Subscription PAST_DUE and 7-day grace period has expired',
      };
    }

    return {
      isEligible: false,
      reason: `Subscription is ineligible due to status: ${subscription.status}`,
    };
  }

  /**
   * Transforms payment attempt facts into raw KPI observation vectors.
   */
  public extractKpiFacts(attempts: PaymentAttemptFact[]): Record<string, number[]> {
    const revenue: number[] = [];
    const orders: number[] = [];
    const paymentAttempts: number[] = [];
    const successfulPayments: number[] = [];
    const failedPayments: number[] = [];

    for (const attempt of attempts) {
      orders.push(1);
      paymentAttempts.push(1);
      if (attempt.status === 'SUCCEEDED') {
        revenue.push(attempt.amount);
        successfulPayments.push(1);
      } else {
        failedPayments.push(1);
      }
    }

    return {
      revenue,
      orders,
      payment_attempts: paymentAttempts,
      successful_payments: successfulPayments,
      failed_payments: failedPayments,
    };
  }

  /**
   * Converts payment attempt facts to KPIObservationInput records.
   */
  public toObservationInputs(attempts: PaymentAttemptFact[]): KPIObservationInput[] {
    const observations: KPIObservationInput[] = [];

    for (const attempt of attempts) {
      observations.push({
        variableAlias: 'orders',
        value: 1,
        recordedAt: attempt.occurredAt,
      });
      observations.push({
        variableAlias: 'payment_attempts',
        value: 1,
        recordedAt: attempt.occurredAt,
      });

      if (attempt.status === 'SUCCEEDED') {
        observations.push({
          variableAlias: 'revenue',
          value: attempt.amount,
          recordedAt: attempt.occurredAt,
        });
        observations.push({
          variableAlias: 'successful_payments',
          value: 1,
          recordedAt: attempt.occurredAt,
        });
      } else {
        observations.push({
          variableAlias: 'failed_payments',
          value: 1,
          recordedAt: attempt.occurredAt,
        });
      }
    }

    return observations;
  }
}