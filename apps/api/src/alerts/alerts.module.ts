import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WorkerModule } from "../worker/worker.module";
import { AlertEscalationService } from "./alert-escalation.service";
import { AlertsController } from "./alerts.controller";
import { AlertsService } from "./alerts.service";

@Module({
  imports: [AuthModule, PrismaModule, WorkerModule],
  controllers: [AlertsController],
  providers: [AlertsService, AlertEscalationService],
  exports: [AlertsService, AlertEscalationService],
})
export class AlertsModule {}
