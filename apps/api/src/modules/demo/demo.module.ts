import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { DemoController } from './demo.controller.js';
import { DemoSeeder } from './demo-seeder.js';
import { DemoService } from './demo.service.js';

/** Ambiente demonstrativo (RF131): reutiliza autenticação e os services financeiros. */
@Module({
  imports: [AuthModule, FinanceModule],
  controllers: [DemoController],
  providers: [DemoService, DemoSeeder],
})
export class DemoModule {}
