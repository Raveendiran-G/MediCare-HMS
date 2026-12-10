import type { Request } from 'express';
import { repo } from './repository.js';

export async function recordAuditLog(params: {
  req?: Request;
  userId?: string | null;
  userName?: string;
  userRole?: string;
  action: string;
  module: string;
  recordId?: string;
  details?: string;
}): Promise<void> {
  try {
    const authUser = (params.req as any)?.user;
    const ip =
      (params.req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      params.req?.socket?.remoteAddress ||
      '127.0.0.1';

    await repo.create('audit_logs', {
      userId: params.userId ?? authUser?._id ?? null,
      userName: params.userName ?? authUser?.name ?? 'System',
      userRole: params.userRole ?? authUser?.role ?? 'System',
      action: params.action,
      module: params.module,
      recordId: params.recordId || '',
      details: params.details || '',
      timestamp: new Date().toISOString(),
      ipAddress: ip,
      hospitalId: authUser?.hospitalId || 'HOSP-001',
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', (err as Error).message);
  }
}

export async function createNotification(params: {
  userId?: string | null;
  targetRoles?: string[];
  title: string;
  message: string;
  notificationType:
    | 'New Appointment'
    | 'Appointment Confirmation'
    | 'Appointment Reminder'
    | 'Appointment Cancellation'
    | 'Patient Admission'
    | 'Patient Discharge'
    | 'Payment Reminder'
    | 'Payment Received'
    | 'Low Medicine Stock'
    | 'Medicine Expiry'
    | 'Laboratory Report Completed'
    | 'System';
  hospitalId?: string;
}): Promise<void> {
  try {
    await repo.create('notifications', {
      userId: params.userId ?? null,
      targetRoles: params.targetRoles || ['Super Admin', 'Hospital Admin'],
      title: params.title,
      message: params.message,
      notificationType: params.notificationType,
      isRead: false,
      hospitalId: params.hospitalId || 'HOSP-001',
    });
  } catch (err) {
    console.error('[Notification] Failed to create notification:', (err as Error).message);
  }
}
