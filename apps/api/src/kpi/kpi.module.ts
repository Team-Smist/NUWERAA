import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiPaymentMockService } from './kpi-payment-mock.service';
import { PaymentFactsService } from './payment-facts.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';

@Module({
  imports: [PrismaModule],
  providers: [
    KpiDslParser,
    KpiEngineService,
    KpiPaymentMockService,
    {
      provide: PaymentFactsService,
      useExisting: KpiPaymentMockService,
    },
    KpiBreachService,
    KpiEvaluationLifecycleService,
  ],
  exports: [
    KpiDslParser,
    KpiEngineService,
    KpiPaymentMockService,
    PaymentFactsService,
    KpiBreachService,
    KpiEvaluationLifecycleService,
  ],
})
export class KpiModule {}
