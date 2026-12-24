import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AlertsModule } from '../alerts/alerts.module';
import { PrismaModule } from '../prisma/prisma.module';
import { KpiController } from './kpi.controller';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiPaymentMockService } from './kpi-payment-mock.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiDashboardService } from './kpi-dashboard.service';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';
import { KpiScopeService } from './kpi-scope.service';

const allowPaymentMockInProd =
  process.env.ALLOW_KPI_PAYMENT_MOCK === 'true';

@Module({
  imports: [PrismaModule, AiModule, AlertsModule],
  controllers: [KpiController],
  providers: [
    KpiDslParser,
    KpiEngineService,
    KpiOwnershipValidator,
    KpiScopeService,
    KpiDashboardService,
    {
      provide: KpiPaymentMockService,
      useFactory: () => {
        if (process.env.NODE_ENV === 'production' && !allowPaymentMockInProd) {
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
    KpiScopeService,
    KpiDashboardService,
    KpiPaymentMockService,
    KpiBreachService,
    KpiEvaluationLifecycleService,
  ],
})
export class KpiModule {}