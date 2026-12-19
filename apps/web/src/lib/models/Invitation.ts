import mongoose, { Schema, Model } from 'mongoose';
import { CreationRequestSchema, type ICreationRequest } from '@/lib/financial-write';
// `populate()` finds the model a `ref` names in Mongoose's registry, not through an import, and a
// fresh server instance loads only its route's modules. So this model registers every model its
// schema refers to, and any route that loads it can populate it (#947, #186).
import '@/lib/models/Group';
import '@/lib/models/User';

export interface IInvitationDocument {
  _id: mongoose.Types.ObjectId;
  group: mongoose.Types.ObjectId;
  invitedBy: mongoose.Types.ObjectId;
  invitedEmail: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  token: string;
  expiresAt: Date;
  /** The sender's `Idempotency-Key` and what it sent (#1323); never part of an answer. */
  creationRequest?: ICreationRequest;
  createdAt: Date;
  updatedAt: Date;
}

const InvitationSchema = new Schema<IInvitationDocument>(
  {
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    invitedEmail: { type: String, required: true, trim: true, lowercase: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'expired'],
      default: 'pending',
    },
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    creationRequest: { type: CreationRequestSchema, default: undefined, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, value) {
        delete value.creationRequest;
        return value;
      },
    },
  },
);

// Indexes
InvitationSchema.index({ token: 1 }, { unique: true });
InvitationSchema.index({ invitedEmail: 1, group: 1 });
InvitationSchema.index({ status: 1, expiresAt: 1 });
// A send's key is scoped to its sender, as a Group's creation key is to its creator (#1323).
InvitationSchema.index(
  { invitedBy: 1, 'creationRequest.key': 1 },
  { unique: true, partialFilterExpression: { 'creationRequest.key': { $type: 'string' } } },
);

const Invitation: Model<IInvitationDocument> =
  mongoose.models.Invitation || mongoose.model<IInvitationDocument>('Invitation', InvitationSchema);

export default Invitation;
