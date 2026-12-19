import {
  getAuthUser,
  unauthorized,
  forbidden,
  success,
  error,
  serverError,
  readJson,
  routeIds,
} from '@/lib/utils/api-response';
import { groupService } from '@/lib/services/group.service';
import { invitationService } from '@/lib/services/invitation.service';
import { parseIdempotencyKey } from '@/lib/financial-write';
import { z } from 'zod/v4';

const inviteSchema = z.object({
  email: z.email('Invalid email address'),
});

// POST /api/groups/[id]/invite — Send email invitation
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getAuthUser();
    if (!user) return unauthorized();

    const { id } = await routeIds(params);

    const isMember = await groupService.isMember(id, user.id!);
    if (!isMember) return forbidden();

    const body = await readJson(req);
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return error('Invalid email address', 422, 'VALIDATION_ERROR');
    }

    // A keyed repeat returns the invitation the first send made, instead of already invited.
    const invitation = await invitationService.create(
      id,
      parsed.data.email,
      user.id!,
      parseIdempotencyKey(req.headers.get('Idempotency-Key')),
    );
    return success(invitation, 201);
  } catch (err) {
    return serverError(err);
  }
}
