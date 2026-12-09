import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';

/** Who performs the action and from where. */
export interface Actor {
  id: string;
  ip: string | null;
}

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  /**
   * Receives the EntityManager of the change's transaction: the action and its
   * audit entry commit together or neither does. There is never a change
   * without a trace, nor a trace of a change that did not happen.
   */
  async record(manager: EntityManager, actor: Actor, entry: AuditEntry): Promise<void> {
    await manager.save(
      manager.create(AuditLog, {
        actorId: actor.id,
        ip: actor.ip,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata ?? {},
      }),
    );
  }

  latest(limit: number): Promise<AuditLog[]> {
    return this.logs.find({ order: { createdAt: 'DESC' }, take: limit });
  }
}
