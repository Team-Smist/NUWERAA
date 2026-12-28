import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ConnectorExecutorService } from "./connector-executor.service";
import { DataSourcesController } from "./data-sources.controller";
import { DataSourcesService } from "./data-sources.service";
import { ImportBatchesService } from "./import-batches.service";
import { OpenMetadataProfilingAdapterService } from "./openmetadata-profiling.adapter";

@Module({
  imports: [AuthModule],
  controllers: [DataSourcesController],
  providers: [
    DataSourcesService,
    ImportBatchesService,
    ConnectorExecutorService,
    {
      provide: OpenMetadataProfilingAdapterService,
      useFactory: () => new OpenMetadataProfilingAdapterService(),
    },
  ],
})
export class DataSourcesModule {}
