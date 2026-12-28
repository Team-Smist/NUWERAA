import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WorkerModule } from "../worker/worker.module";
import { AlertEscalationService } from "./alert-escalation.service";
import { AlertsController } from "./alerts.controller";
import { AlertsService } from "./alerts.service";
import { CustomerAuditController } from "./customer-audit.controller";
import { PlatformAuditController } from "./platform-audit.controller";

@Module({
  imports: [AuthModule, PrismaModule, WorkerModule],
  controllers: [AlertsController, CustomerAuditController, PlatformAuditController],
  providers: [AlertsService, AlertEscalationService],
  exports: [AlertsService, AlertEscalationService],
})
export class AlertsModule {}
