import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditEvent } from './audit-event.entity.js';

interface AuditRecord {
  workspaceId: string | null;
  actorUserId: string | null;
  entityType: string;
  entityId: string | null;
  action: string;
  changes?: Record<string, unknown> | null;
}

@Injectable()
export class AuditService {
  async record(manager: EntityManager, event: AuditRecord): Promise<void> {
    const entity = manager.create(AuditEvent, { ...event, changes: event.changes ?? null });
    await manager.save(entity);
  }
}
