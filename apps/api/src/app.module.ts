import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { DataSourcesModule } from "./data-sources/data-sources.module";

@Module({ controllers: [HealthController], imports: [DataSourcesModule] })
export class AppModule {}
