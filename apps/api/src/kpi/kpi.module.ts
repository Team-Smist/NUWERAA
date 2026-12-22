import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { PrismaModule } from '../prisma/prisma.module';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiPaymentMockService } from './kpi-payment-mock.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';

@Module({
  imports: [PrismaModule, AlertsModule],
  providers: [
    KpiDslParser,
    KpiEngineService,
    KpiOwnershipValidator,
    {
      provide: KpiPaymentMockService,
      useFactory: () => {
        if (process.env.NODE_ENV === 'production') {
          throw new Error(
            'KpiPaymentMockService is strictly forbidden in production module registry'
          );
        }
        return new KpiPaymentMockService();
      },
    },
    KpiBreachService,
    KpiEvaluationLifecycleService,
  ],
  exports: [
    KpiDslParser,
    KpiEngineService,
    KpiOwnershipValidator,
    KpiPaymentMockService,
    KpiBreachService,
    KpiEvaluationLifecycleService,
  ],
})
export class KpiModule {}
