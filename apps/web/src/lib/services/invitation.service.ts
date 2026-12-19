import { Refusal } from '@splitbook/shared/refusals';
import { withGroupMutation } from '@/lib/group-mutation';
import connectDB from '@/lib/db';
import Invitation from '@/lib/models/Invitation';
import Group from '@/lib/models/Group';
// Registers the model `populate('invitedBy')` needs. A fresh server instance loads only the
// modules of the route it serves, so invitations must not rely on another route (#186).
import '@/lib/models/User';
import { activityService } from './activity.service';
import { invitationEmailMatches } from '@splitbook/shared/invitation-ownership';
import crypto from 'crypto';
import { assertCreateReplay, createRequestMetadata } from '@/lib/financial-write';
import { ensureLedgerWriteIndexes } from '@/lib/ledger-indexes';

/** What a sent invitation's answer carries of its Group and its sender. */
const SENT_FIELDS = [
  { path: 'group', select: 'name category' },
  { path: 'invitedBy', select: 'name email image' },
];

export class InvitationService {
  /**
   * Create an email invitation. With a send key (#1323), a repeat of that send by the same sender,
   * for the same Group and address, returns the invitation it made instead of refusing it as
   * already invited: Android's HTTP layer resends a write whose reply was lost. The same key with
   * another Group or address is refused, as a Group creation key is.
   */
  async create(groupId: string, email: string, invitedById: string, requestKey?: string) {
    await connectDB();
    const command = { group: groupId, invitedEmail: email.trim().toLowerCase() };

    if (requestKey) {
      await ensureLedgerWriteIndexes();
      const replay = await this.findSent(invitedById, requestKey, command);
      if (replay) return replay;
    }

    // Check if already a member
    const group = await Group.findById(groupId);
    if (!group) throw new Error('Group not found');

    // Check for existing pending invitation
    const existing = await Invitation.findOne({
      group: groupId,
      invitedEmail: command.invitedEmail,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });

    if (existing) {
      // A concurrent send with the same key may have made it since the check above.
      const replay = requestKey && (await this.findSent(invitedById, requestKey, command));
      if (replay) return replay;
      throw new Refusal('ALREADY_INVITED');
    }

    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 day expiry

    let invitation;
    try {
      invitation = await withGroupMutation(groupId, async () =>
        Invitation.create({
          group: groupId,
          invitedBy: invitedById,
          invitedEmail: command.invitedEmail,
          token,
          expiresAt,
          ...(requestKey ? { creationRequest: createRequestMetadata(requestKey, command) } : {}),
        }),
      );
    } catch (err) {
      // A concurrent send with the same key committed first.
      if (requestKey && (err as { code?: number }).code === 11000) {
        const replay = await this.findSent(invitedById, requestKey, command);
        if (replay) return replay;
      }
      throw err;
    }

    return invitation.populate(SENT_FIELDS);
  }

  /** The invitation an earlier send with this key made, if the same sender sent the same. */
  private async findSent(
    invitedById: string,
    requestKey: string,
    command: { group: string; invitedEmail: string },
  ) {
    const sent = await Invitation.findOne({
      invitedBy: invitedById,
      'creationRequest.key': requestKey,
    }).select('+creationRequest');
    if (!sent) return null;
    assertCreateReplay(sent.creationRequest!, command);
    return sent.populate(SENT_FIELDS);
  }

  /**
   * Get pending invitations for a user's email.
   */
  async getPendingByEmail(email: string) {
    await connectDB();
    return Invitation.find({
      invitedEmail: email.toLowerCase(),
      status: 'pending',
      expiresAt: { $gt: new Date() },
    })
      .populate('group', 'name category members')
      .populate('invitedBy', 'name email image')
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * Accept an invitation.
   */
  async accept(invitationId: string, userId: string, userEmail: string) {
    await connectDB();

    const invitation = await Invitation.findById(invitationId);
    if (!invitation) return null;

    if (!invitationEmailMatches(invitation.invitedEmail, userEmail)) return null;

    if (invitation.status !== 'pending') {
      throw new Refusal('INVITATION_NOT_PENDING');
    }

    if (new Date() > invitation.expiresAt) {
      invitation.status = 'expired';
      await withGroupMutation(String(invitation.group), async () => invitation.save());
      throw new Refusal('INVITATION_EXPIRED');
    }

    // Update invitation status
    invitation.status = 'accepted';
    await withGroupMutation(String(invitation.group), async () => invitation.save());

    // Add user to group
    const group = await Group.findById(invitation.group);
    if (!group) return null;

    const alreadyMember = group.members.some((m) => m.user.toString() === userId);

    if (!alreadyMember) {
      group.members.push({
        user: userId as unknown as import('mongoose').Types.ObjectId,
        role: 'member',
        joinedAt: new Date(),
      });
      await withGroupMutation(String(invitation.group), async () => group.save());

      await activityService.log(group._id.toString(), 'member_joined', userId, {
        method: 'invite',
      });
    }

    return invitation;
  }

  /**
   * Decline an invitation.
   */
  async decline(invitationId: string, userEmail: string) {
    await connectDB();

    const invitation = await Invitation.findById(invitationId);
    if (!invitation) return null;

    if (!invitationEmailMatches(invitation.invitedEmail, userEmail)) return null;

    invitation.status = 'declined';
    await withGroupMutation(String(invitation.group), async () => invitation.save());

    return invitation;
  }
}

export const invitationService = new InvitationService();
