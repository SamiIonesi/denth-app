import { Global, Module } from '@nestjs/common';
import { ActorService } from './actor.service';

/** Shared helpers available everywhere without importing the module. */
@Global()
@Module({
  providers: [ActorService],
  exports: [ActorService],
})
export class CommonModule {}
