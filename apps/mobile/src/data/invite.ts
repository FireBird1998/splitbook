import { z } from 'zod';
import { objectId } from './dto';

/**
 * The Invite sheet (#1307): Invite on a Group's top bar and on Members opens it, with three
 * choices: share the current link, as Invite did before; invite one email address; and make a
 * new link, which asks first because the old one stops working. Each write is online only, sent
 * once and only on the member's tap (ADR 0006).
 */

/** The Group's current invite link, as the server last answered it. */
export interface InviteLink {
  code: string;
  url: string;
  expiresAt: Date;
}

/**
 * 'open' shows the three choices; 'email' the address sheet over them, and 'sending' while its
 * invitation is sent; 'confirm' asks before a new link, and 'renewing' while it is made. Back and
 * Cancel close the top-most sheet first; nothing closes one while it sends.
 */
export type InviteStatus = 'closed' | 'open' | 'email' | 'sending' | 'confirm' | 'renewing';

/** What the sheet leaves behind on its page: a sent invitation, or a new link to share. */
export interface InviteDone {
  kind: 'sent' | 'link';
  message: string;
}

export interface InviteState {
  groupId: string | null;
  /** The page it opened over, which it belongs to, with its Snackbar. */
  screen: 'group' | 'members' | null;
  status: InviteStatus;
  /** The current link, once the server has said; null for none or not known yet. */
  link: InviteLink | null;
  /** Whether `link` is the server's answer in this opening: a null link then means none. */
  linkKnown: boolean;
  /** The address typed on the email sheet. */
  email: string;
  /** The address's problem, at the field: this phone's check, or the server's words. */
  emailError: string | null;
  /** A failure said on the sheet, such as a dropped request; nothing was sent again. */
  message: string | null;
  /**
   * The last address sent in this opening, with its `Idempotency-Key` (#1323). Send again for the
   * same address reuses the key, so the server returns the invitation it already made; another
   * address gets a new key.
   */
  attempt: { email: string; key: string } | null;
  done: InviteDone | null;
}

/** Nothing open; `done` is the Snackbar on the page it was opened over. */
export const closedInvite = (
  done: InviteDone | null = null,
  groupId: string | null = null,
  screen: InviteState['screen'] = null,
): InviteState => ({
  groupId: done ? groupId : null,
  screen: done ? screen : null,
  status: 'closed',
  link: null,
  linkKnown: false,
  email: '',
  emailError: null,
  message: null,
  attempt: null,
  done,
});

export const inviteWords = {
  needsConnection: 'Inviting needs a connection.',
  invalidEmail: 'Enter a valid email address.',
  sent: (email: string) => `Invitation sent to ${email}`,
  newLinkReady: 'New invite link ready',
  /**
   * The sent invitation's reply was lost: it may be there. Send again reuses the address's key, so
   * the server answers with the invitation if it was made (#1323). Android's HTTP layer may itself
   * have resent it, so this never says nothing was sent again.
   */
  sendLost: (product: string) =>
    `The connection dropped before ${product} answered, so the invitation may have been sent. Send again to check; it won’t invite them twice.`,
  sendFailed: (reason: string) => `The invitation wasn’t sent. ${reason}`,
  /** The link read after a lost reply is still the old one. */
  renewNotMade: 'The connection dropped, so no new link was made. Nothing was sent again.',
  renewUnknown: (product: string) =>
    `The connection dropped before ${product} answered, so a new link may have been made. Nothing was sent again.`,
  renewFailed: (reason: string) => `No new link was made. ${reason}`,
} as const;

/**
 * The address as it is sent: trimmed. The server checks it with zod's email rule
 * (`apps/web/src/app/api/groups/[id]/invite/route.ts`), so this phone checks it with the same
 * rule, and never sends one the server would refuse for its shape.
 */
export const inviteEmail = (typed: string) => typed.trim();
const emailRule = z.email();
export function inviteEmailError(typed: string): string | null {
  return emailRule.safeParse(inviteEmail(typed)).success ? null : inviteWords.invalidEmail;
}

const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

/** GET or POST `/api/groups/:id/invite-link`: the current link, or none (all null). */
export function parseCurrentInviteLink(value: unknown): InviteLink | null {
  const data = z
    .object({
      data: z.union([
        z.object({
          inviteCode: z.literal(null),
          inviteUrl: z.literal(null),
          expiresAt: z.literal(null),
        }),
        z.object({
          inviteCode: z.string().regex(/^[a-f\d]{8}$/),
          inviteUrl: z.url(),
          expiresAt: timestamp,
        }),
      ]),
    })
    .parse(value).data;
  return data.inviteCode === null
    ? null
    : { code: data.inviteCode, url: data.inviteUrl, expiresAt: data.expiresAt };
}

/** A link that still works at `now`; an expired one counts as none, as the server reads it. */
export const liveInviteLink = (link: InviteLink | null, now: number) =>
  link && link.expiresAt.getTime() > now ? link : null;

/**
 * An email invitation as the server returns it: the one just sent (POST
 * `/api/groups/:id/invite`), or one of the invitee's pending ones (GET `/api/invitations`, #1308).
 * The server populates its Group and who invited; its token is never kept.
 */
export interface Invitation {
  id: string;
  email: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  expiresAt: Date;
  /** Its Group; `category` is the Group's Theme when the server sends it, as Home's read does. */
  group: { id: string; name: string; category: string | null } | null;
  invitedBy: { name: string; email: string | null; image: string | null } | null;
}

const invitationSchema = z
  .object({
    _id: objectId,
    invitedEmail: z.string().min(1),
    status: z.enum(['pending', 'accepted', 'declined', 'expired']),
    expiresAt: timestamp,
    group: z
      .union([
        z.object({ _id: objectId, name: z.string(), category: z.string().nullable().optional() }),
        objectId,
        z.null(),
      ])
      .optional(),
    invitedBy: z
      .union([
        z.object({
          name: z.string(),
          email: z.string().nullable().optional(),
          image: z.string().nullable().optional(),
        }),
        objectId,
        z.null(),
      ])
      .optional(),
  })
  .transform(
    (value): Invitation => ({
      id: value._id,
      email: value.invitedEmail,
      status: value.status,
      expiresAt: value.expiresAt,
      group:
        value.group && typeof value.group === 'object'
          ? { id: value.group._id, name: value.group.name, category: value.group.category ?? null }
          : null,
      invitedBy:
        value.invitedBy && typeof value.invitedBy === 'object'
          ? {
              name: value.invitedBy.name,
              email: value.invitedBy.email ?? null,
              image: value.invitedBy.image ?? null,
            }
          : null,
    }),
  );

export const parseInvitation = (value: unknown): Invitation => invitationSchema.parse(value);
/** POST `/api/groups/:id/invite`'s answer. */
export const parseSentInvitation = (value: unknown): Invitation =>
  z.object({ data: invitationSchema }).parse(value).data;
/** GET `/api/invitations`: the signed-in account's pending invitations (#1308). */
export const parseInvitations = (value: unknown): Invitation[] =>
  z.object({ data: z.array(invitationSchema) }).parse(value).data;
