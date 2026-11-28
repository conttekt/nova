import type { CallKind, CallRecord } from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export function createCallsService(ctx: StoreContext) {
  return {
    logCall(params: {
      conversationId: string;
      peerName: string;
      peerUserId?: string;
      avatarColor: string;
      kind: CallKind;
      isGroup: boolean;
      durationSec: number;
      state?: CallRecord['state'];
    }): CallRecord {
      const db = ctx.getDb();
      const rec: CallRecord = {
        id: `call-${Date.now()}`,
        conversationId: params.conversationId,
        peerName: params.peerName,
        peerUserId: params.peerUserId,
        avatarColor: params.avatarColor,
        kind: params.kind,
        direction: 'outgoing',
        isGroup: params.isGroup,
        state: params.state ?? 'ended',
        startedAt: new Date().toISOString(),
        durationSec: params.durationSec,
        participants: [
          {
            userId: db.me.id,
            displayName: db.me.displayName,
            avatarColor: db.me.avatarColor,
            muted: false,
            cameraOn: params.kind === 'video',
            speaking: false,
          },
        ],
      };
      db.calls.unshift(rec);
      ctx.persist();
      return rec;
    },
  };
}
