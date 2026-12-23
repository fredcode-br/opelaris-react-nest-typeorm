import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { today } from './finance-dates.js';
import { RecurrencesService } from './recurrences.service.js';

/**
 * RF098 sem agendador (mesma ideia da ADR-009): a primeira requisição autenticada do dia lança
 * as cobranças recorrentes vencidas do ambiente antes de responder, então nenhuma tela mostra
 * valor desatualizado. Uma falha não derruba a requisição e é tentada de novo na próxima.
 */
@Injectable()
export class RecurrenceSyncInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RecurrenceSyncInterceptor.name);
  private day = '';
  private readonly done = new Map<string, Promise<void>>();

  constructor(private readonly recurrences: RecurrencesService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const { auth } = context.switchToHttp().getRequest<Request>();
    if (auth) await this.sync(auth);
    return next.handle();
  }

  private sync(auth: AuthContext): Promise<void> {
    const now = today();
    if (now !== this.day) {
      this.day = now;
      this.done.clear();
    }
    const running = this.done.get(auth.workspaceId);
    if (running) return running;
    const work = this.recurrences.launchWorkspace(auth).catch((error: unknown) => {
      if (this.done.get(auth.workspaceId) === work) this.done.delete(auth.workspaceId);
      this.logger.error(`Falha ao lançar recorrências: ${(error as Error).name}`);
    });
    this.done.set(auth.workspaceId, work);
    return work;
  }
}
