import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { PayHereWebhookController } from "./payhere-webhook.controller";

@Module({
  imports: [PrismaModule],
  controllers: [BillingController, PayHereWebhookController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
