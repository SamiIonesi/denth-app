export type Lang = 'ro' | 'en';

export interface EmailContent {
  subject: string;
  text: string;
}

const appUrl = () =>
  process.env.FRONTEND_URL?.split(',')[0] ?? 'http://localhost:5173';

export const links = {
  verifyEmail: (token: string) => `${appUrl()}/verify-email?token=${token}`,
  resetPassword: (token: string) => `${appUrl()}/reset-password?token=${token}`,
  acceptInvitation: (token: string) =>
    `${appUrl()}/accept-invitation?token=${token}`,
};

export function verifyEmailTemplate(lang: Lang, link: string): EmailContent {
  return lang === 'ro'
    ? {
        subject: 'DenTh - confirmă adresa de email',
        text: `Bun venit la DenTh!\n\nConfirmă adresa de email accesând linkul (valabil 24 de ore):\n${link}\n\nDacă nu ai creat tu acest cont, ignoră mesajul.`,
      }
    : {
        subject: 'DenTh - confirm your email address',
        text: `Welcome to DenTh!\n\nConfirm your email address using this link (valid for 24 hours):\n${link}\n\nIf you did not create this account, ignore this message.`,
      };
}

export function resetPasswordTemplate(lang: Lang, link: string): EmailContent {
  return lang === 'ro'
    ? {
        subject: 'DenTh - resetare parolă',
        text: `Ai cerut resetarea parolei. Folosește linkul de mai jos (valabil 1 oră):\n${link}\n\nDacă nu ai cerut tu resetarea, ignoră mesajul.`,
      }
    : {
        subject: 'DenTh - password reset',
        text: `You requested a password reset. Use the link below (valid for 1 hour):\n${link}\n\nIf you did not request it, ignore this message.`,
      };
}

export function invitationTemplate(
  lang: Lang,
  link: string,
  roleLabel: string,
): EmailContent {
  return lang === 'ro'
    ? {
        subject: 'DenTh - invitație pentru crearea contului',
        text: `Ai fost invitat(ă) să îți creezi un cont DenTh cu rolul ${roleLabel}.\nFinalizează înregistrarea aici (valabil 7 zile):\n${link}`,
      }
    : {
        subject: 'DenTh - invitation to create your account',
        text: `You have been invited to create a DenTh account with the role ${roleLabel}.\nComplete the registration here (valid for 7 days):\n${link}`,
      };
}

export function supplierOrderTemplate(
  orderId: number,
  clinicName: string,
  lines: { name: string; quantity: number; unit: string }[],
): EmailContent {
  const body = lines
    .map((l) => `- ${l.name}: ${l.quantity} ${l.unit}`)
    .join('\n');
  return {
    subject: `Comandă nouă #${orderId} - ${clinicName}`,
    text: `Bună ziua,\n\nVă transmitem comanda #${orderId} din partea ${clinicName}:\n\n${body}\n\nVă rugăm să confirmați primirea comenzii.\nMulțumim!`,
  };
}
