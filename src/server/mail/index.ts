import "server-only";
import type { Database } from "../db/types";
import { newId } from "../auth/tokens";

/**
 * Outgoing email. Everything the shop sends (password resets, email verification, order confirmations) goes through
 * `Mailer.send`. Until a real provider is connected the `outbox` driver keeps each message in the database and shows it in
 * the admin panel under Outbox, so every flow can be tried end to end without sending anything.
 *
 * To send real email, add a class here that implements `Mailer` (Resend, Postmark, SMTP...) and select it with
 * MAIL_DRIVER in `createMailer`. Nothing else changes.
 */
export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** what the message is for: `password-reset`, `email-verify`, `order-confirmation`, ... */
  kind: string;
}

export interface Mailer {
  readonly driver: string;
  /**
   * True only when `send` really delivers the message to the recipient. The outbox and memory drivers only keep it, so the
   * shop must not tell anyone "we emailed you" while this is false: it says what is true instead.
   */
  readonly delivers: boolean;
  send(mail: Mail): Promise<void>;
}

const OUTBOX_LIMIT = 300;

export class OutboxMailer implements Mailer {
  readonly driver = "outbox";
  readonly delivers = false;
  constructor(
    private readonly db: Database,
    private readonly now: () => Date = () => new Date()
  ) {}

  async send(mail: Mail): Promise<void> {
    await this.db.insert("outbox", { id: newId("mail"), at: this.now().toISOString(), ...mail });
    // keep the outbox from growing without bound
    const extra = (await this.db.count("outbox")) - OUTBOX_LIMIT;
    if (extra > 0) {
      const oldest = await this.db.find("outbox", { sort: { by: "at" }, limit: extra });
      await Promise.all(oldest.map((m) => this.db.delete("outbox", m.id)));
    }
  }
}

/** Collects messages in memory. Used by the tests. */
export class MemoryMailer implements Mailer {
  readonly driver = "memory";
  readonly delivers = false;
  readonly sent: Mail[] = [];
  async send(mail: Mail) {
    this.sent.push(mail);
  }
}

export function createMailer(driver: string, db: Database, now?: () => Date): Mailer {
  if (driver === "outbox") return new OutboxMailer(db, now);
  if (driver === "memory") return new MemoryMailer();
  throw new Error(`Unknown MAIL_DRIVER "${driver}". Available: outbox, memory. To send real email, add a Mailer implementation in src/server/mail/index.ts.`);
}
