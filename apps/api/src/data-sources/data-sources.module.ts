import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DataSourcesController } from "./data-sources.controller";
import { DataSourcesService } from "./data-sources.service";
import { ImportBatchesService } from "./import-batches.service";

@Module({
  imports: [AuthModule],
  controllers: [DataSourcesController],
  providers: [DataSourcesService, ImportBatchesService],
})
export class DataSourcesModule {}
