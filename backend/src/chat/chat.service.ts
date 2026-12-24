import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

/**
 * Simple 1-to-1 chat between a patient and the clinic staff he has an
 * appointment with. Messages are stored in the database and pushed live
 * to the receiver over Socket.IO (`chat:message`).
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Patient <-> doctor, or patient <-> assistant of a clinic he visits. */
  async canChat(userA: number, userB: number): Promise<boolean> {
    if (userA === userB) return false;
    const users = await this.prisma.user.findMany({
      where: { id: { in: [userA, userB] }, active: true },
      select: {
        id: true,
        role: true,
        patient: { select: { id: true } },
        doctor: { select: { id: true, clinicId: true } },
        assistant: { select: { clinicId: true } },
      },
    });
    if (users.length !== 2) return false;

    const patient = users.find((u) => u.role === 'PATIENT');
    const staff = users.find(
      (u) => u.role === 'DOCTOR' || u.role === 'ASSISTANT',
    );
    if (!patient?.patient || !staff) return false;

    if (staff.doctor) {
      const link = await this.prisma.appointment.findFirst({
        where: { patientId: patient.patient.id, doctorId: staff.doctor.id },
        select: { id: true },
      });
      return !!link;
    }
    const clinicId = staff.assistant!.clinicId;
    const link = await this.prisma.appointment.findFirst({
      where: { patientId: patient.patient.id, doctor: { clinicId } },
      select: { id: true },
    });
    return !!link;
  }

  /** Who the user may start / continue a chat with. */
  async contacts(userId: number, role: string) {
    if (role === 'PATIENT') {
      const patient = await this.prisma.patient.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!patient) return [];
      const doctors = await this.prisma.doctor.findMany({
        where: {
          active: true,
          appointments: { some: { patientId: patient.id } },
        },
        select: { userId: true, firstName: true, lastName: true },
      });
      return doctors.map((d) => ({
        userId: d.userId,
        name: `Dr. ${d.firstName} ${d.lastName}`,
        role: 'DOCTOR',
      }));
    }
    if (role === 'DOCTOR') {
      const doctor = await this.prisma.doctor.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!doctor) return [];
      const patients = await this.prisma.patient.findMany({
        where: { appointments: { some: { doctorId: doctor.id } } },
        select: { userId: true, firstName: true, lastName: true },
      });
      return patients.map((p) => ({
        userId: p.userId,
        name: `${p.firstName} ${p.lastName}`,
        role: 'PATIENT',
      }));
    }
    if (role === 'ASSISTANT') {
      const assistant = await this.prisma.assistant.findUnique({
        where: { userId },
        select: { clinicId: true },
      });
      if (!assistant) return [];
      const patients = await this.prisma.patient.findMany({
        where: {
          appointments: { some: { doctor: { clinicId: assistant.clinicId } } },
        },
        select: { userId: true, firstName: true, lastName: true },
      });
      return patients.map((p) => ({
        userId: p.userId,
        name: `${p.firstName} ${p.lastName}`,
        role: 'PATIENT',
      }));
    }
    return [];
  }

  async send(senderId: number, receiverId: number, content: string) {
    if (!(await this.canChat(senderId, receiverId))) {
      throw new ForbiddenException('You cannot chat with this user.');
    }
    const message = await this.prisma.chatMessage.create({
      data: { senderId, receiverId, content: content.trim() },
    });
    this.realtime.emitToUser(receiverId, 'chat:message', message);
    return message;
  }

  /** Last messages exchanged with one user (oldest first). */
  async history(
    userId: number,
    otherId: number,
    beforeId?: number,
    limit = 50,
  ) {
    if (!(await this.canChat(userId, otherId))) {
      throw new ForbiddenException('You cannot chat with this user.');
    }
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        id: beforeId ? { lt: beforeId } : undefined,
        OR: [
          { senderId: userId, receiverId: otherId },
          { senderId: otherId, receiverId: userId },
        ],
      },
      orderBy: { id: 'desc' },
      take: limit,
    });
    return rows.reverse();
  }

  /** Marks everything received from `otherId` as read. */
  async markRead(userId: number, otherId: number) {
    const result = await this.prisma.chatMessage.updateMany({
      where: { senderId: otherId, receiverId: userId, read: false },
      data: { read: true },
    });
    if (result.count > 0) {
      this.realtime.emitToUser(otherId, 'chat:read', { byUserId: userId });
    }
    return { updated: result.count };
  }

  /** One row per conversation: last message + unread count. */
  async conversations(userId: number) {
    const messages = await this.prisma.chatMessage.findMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      orderBy: { id: 'desc' },
      take: 500,
    });

    const map = new Map<
      number,
      {
        otherUserId: number;
        lastMessage: (typeof messages)[number];
        unread: number;
      }
    >();
    for (const m of messages) {
      const other = m.senderId === userId ? m.receiverId : m.senderId;
      const entry = map.get(other) ?? {
        otherUserId: other,
        lastMessage: m,
        unread: 0,
      };
      if (m.receiverId === userId && !m.read) entry.unread += 1;
      map.set(other, entry);
    }

    const others = await this.prisma.user.findMany({
      where: { id: { in: [...map.keys()] } },
      select: {
        id: true,
        role: true,
        patient: { select: { firstName: true, lastName: true } },
        doctor: { select: { firstName: true, lastName: true } },
        assistant: { select: { firstName: true, lastName: true } },
      },
    });
    const names = new Map(
      others.map((u) => {
        const p = u.patient ?? u.doctor ?? u.assistant;
        const base = p ? `${p.firstName} ${p.lastName}` : `#${u.id}`;
        return [u.id, u.role === 'DOCTOR' ? `Dr. ${base}` : base];
      }),
    );

    return [...map.values()].map((c) => ({
      ...c,
      name: names.get(c.otherUserId) ?? `#${c.otherUserId}`,
    }));
  }
}
