import { prisma } from '../prisma';
import { recordAudit } from '../audit';
import { publishEvent } from '../events';
import { notFound } from '../errors';
import type { SessionUser } from '../auth';
import type { RequestMeta } from './customers';
import { generateFollowUpTasks, refreshCustomerMetrics } from '../followup';
import type { noteCreateSchema, noteUpdateSchema } from '../validators';
import type { z } from 'zod';

type NoteCreate = z.infer<typeof noteCreateSchema>;
type NoteUpdate = z.infer<typeof noteUpdateSchema>;

/** Saving a customer note counts as a follow-up and restarts the Ebbinghaus chain. */
export async function createNote(input: NoteCreate, user: SessionUser, meta: RequestMeta = {}) {
  const customer = await prisma.customer.findFirst({ where: { id: input.customerId, deletedAt: null } });
  if (!customer) throw notFound('客户不存在');

  const created = await prisma.$transaction(async (tx) => {
    const note = await tx.note.create({
      data: {
        customerId: input.customerId,
        orderMasterId: input.orderMasterId ?? null,
        scope: input.scope,
        content: input.content,
        isDraft: false,
        authorId: user.id
      }
    });
    await tx.customer.update({
      where: { id: input.customerId },
      data: { lastFollowUpAt: new Date(), lastContactAt: new Date(), overdueDays: 0, isOverdue: false }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'NOTE',
      entityId: note.id,
      customerId: input.customerId,
      orderMasterId: input.orderMasterId ?? null,
      summary: `新增备注：${note.content.slice(0, 50)}`,
      after: note,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return note;
  });

  publishEvent({
    type: 'note.created',
    actor: user.name,
    customerId: input.customerId,
    entityType: 'NOTE',
    entityId: created.id,
    payload: { content: created.content.slice(0, 120), scope: created.scope }
  });

  await generateFollowUpTasks({ customerId: input.customerId }).catch(() => undefined);
  await refreshCustomerMetrics().catch(() => undefined);
  return created;
}

/** Autosave draft (one draft per author + scope + customer). */
export async function saveDraft(
  input: { customerId: string; scope: string; orderMasterId?: string | null; content: string },
  user: SessionUser
) {
  const existing = await prisma.note.findFirst({
    where: {
      customerId: input.customerId,
      authorId: user.id,
      isDraft: true,
      scope: input.scope,
      deletedAt: null
    },
    orderBy: { updatedAt: 'desc' }
  });

  const draft = existing
    ? await prisma.note.update({
        where: { id: existing.id },
        data: { content: input.content, version: { increment: 1 } }
      })
    : await prisma.note.create({
        data: {
          customerId: input.customerId,
          orderMasterId: input.orderMasterId ?? null,
          scope: input.scope,
          content: input.content,
          isDraft: true,
          authorId: user.id
        }
      });

  publishEvent({
    type: 'note.draft',
    actor: user.name,
    customerId: input.customerId,
    entityType: 'NOTE',
    entityId: draft.id,
    payload: { draft: true }
  });
  return draft;
}

export async function publishDraft(draftId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.note.findFirst({ where: { id: draftId, deletedAt: null } });
  if (!before) throw notFound('草稿不存在');
  if (before.authorId && before.authorId !== user.id && user.role !== 'ADMIN') {
    throw notFound('草稿不存在');
  }
  return createNote(
    {
      customerId: before.customerId,
      content: before.content,
      scope: (before.scope as 'CUSTOMER' | 'PURCHASE' | 'LOGISTICS' | 'ORDER') ?? 'CUSTOMER',
      orderMasterId: before.orderMasterId,
      isDraft: false
    },
    user,
    meta
  );
}

export async function updateNote(noteId: string, input: NoteUpdate, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.note.findFirst({ where: { id: noteId, deletedAt: null } });
  if (!before) throw notFound('备注不存在');

  const updated = await prisma.$transaction(async (tx) => {
    const note = await tx.note.update({
      where: { id: noteId },
      data: {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.isDraft !== undefined ? { isDraft: input.isDraft } : {}),
        version: { increment: 1 }
      }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UPDATE',
      entityType: 'NOTE',
      entityId: note.id,
      customerId: note.customerId,
      orderMasterId: note.orderMasterId,
      summary: `编辑备注：${note.content.slice(0, 50)}`,
      before,
      after: note,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return note;
  });

  publishEvent({
    type: 'note.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'NOTE',
    entityId: updated.id,
    payload: { content: updated.content.slice(0, 120) }
  });
  return updated;
}

export async function deleteNote(noteId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.note.findFirst({ where: { id: noteId, deletedAt: null } });
  if (!before) throw notFound('备注不存在');
  const deleted = await prisma.$transaction(async (tx) => {
    const note = await tx.note.update({ where: { id: noteId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'NOTE',
      entityId: note.id,
      customerId: note.customerId,
      orderMasterId: note.orderMasterId,
      summary: `删除备注：${note.content.slice(0, 40)}`,
      before,
      after: note,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return note;
  });
  publishEvent({
    type: 'note.deleted',
    actor: user.name,
    customerId: deleted.customerId,
    entityType: 'NOTE',
    entityId: deleted.id
  });
  return { id: deleted.id };
}

export async function listNotes(customerId: string, includeDraftsFor?: string) {
  return prisma.note.findMany({
    where: {
      customerId,
      deletedAt: null,
      OR: [{ isDraft: false }, ...(includeDraftsFor ? [{ isDraft: true, authorId: includeDraftsFor }] : [])]
    },
    include: { author: { select: { id: true, name: true } }, attachments: true },
    orderBy: { createdAt: 'desc' },
    take: 200
  });
}
