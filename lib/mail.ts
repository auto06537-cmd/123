export type VerificationEmailMessage = {
  to: string;
  subject: string;
  verificationUrl: string;
  expiresInMinutes: number;
  sentAt: Date;
};

export type MailTransport = (message: VerificationEmailMessage) => Promise<void>;

const MAX_MOCK_MESSAGES = 100;
const mockMailbox: VerificationEmailMessage[] = [];
let customTransport: MailTransport | null = null;

export function setMailTransport(transport: MailTransport | null) {
  customTransport = transport;
}

export function getMockMailbox(): readonly VerificationEmailMessage[] {
  return mockMailbox;
}

export function clearMockMailbox() {
  mockMailbox.length = 0;
}

export async function sendRegistrationVerificationEmail(params: {
  to: string;
  verificationUrl: string;
  expiresInMinutes: number;
}): Promise<void> {
  const message: VerificationEmailMessage = {
    to: params.to,
    subject: "ยืนยันอีเมลเพื่อตั้งรหัสผ่านและเปิดใช้งานบัญชี",
    verificationUrl: params.verificationUrl,
    expiresInMinutes: params.expiresInMinutes,
    sentAt: new Date(),
  };

  if (customTransport) {
    await customTransport(message);
    return;
  }

  // Default in-memory mock mailbox for local QA/tests (never logs tokens or links to stdout).
  if (mockMailbox.length >= MAX_MOCK_MESSAGES) {
    mockMailbox.shift();
  }
  mockMailbox.push(message);
}
