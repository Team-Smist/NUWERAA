import { Global, Module } from "@nestjs/common";
import { WorkerRuntimeService } from "./worker-runtime.service";

@Global()
@Module({
  providers: [WorkerRuntimeService],
  exports: [WorkerRuntimeService],
})
export class WorkerModule {}
