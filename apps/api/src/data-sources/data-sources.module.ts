import { Module } from "@nestjs/common";
import { DataSourcesController } from "./data-sources.controller";
import { DataSourcesService } from "./data-sources.service";
import { CustomerContextGuard } from "./customer-context";
import { PrismaService } from "./prisma.service";
@Module({ controllers:[DataSourcesController], providers:[DataSourcesService,CustomerContextGuard,PrismaService] })
export class DataSourcesModule {}
