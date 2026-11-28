import { FEATURE_FLAGS } from '@/src/lib/flags';
import type { Conversation, GroupRole } from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export type GroupPermissionAction =
  | 'send_message'
  | 'edit_info'
  | 'add_member'
  | 'remove_member'
  | 'change_role'
  | 'reset_invite'
  | 'delete_group';

export function canPerformGroupAction(
  conv: Conversation,
  actorId: string,
  action: GroupPermissionAction,
  targetUserId?: string
): boolean {
  if (conv.type !== 'group') return action === 'send_message';
  const actor = conv.members.find((m) => m.userId === actorId);
  if (!actor) return false;
  const role = actor.role;

  switch (action) {
    case 'send_message':
      return !conv.onlyAdminsCanSend || role === 'owner' || role === 'admin';
    case 'edit_info':
      return !conv.onlyAdminsCanEditInfo || role === 'owner' || role === 'admin';
    case 'add_member':
      return !conv.onlyAdminsCanAdd || role === 'owner' || role === 'admin';
    case 'remove_member': {
      if (targetUserId === actorId) return true;
      const target = conv.members.find((m) => m.userId === targetUserId);
      if (!target) return false;
      if (target.role === 'owner') return false;
      if (role === 'owner') return true;
      return role === 'admin' && target.role === 'member';
    }
    case 'change_role':
      return role === 'owner' && Boolean(targetUserId && targetUserId !== actorId);
    case 'reset_invite':
      return role === 'owner' || role === 'admin';
    case 'delete_group':
      return role === 'owner';
    default:
      return false;
  }
}

export function createGroupsService(ctx: StoreContext) {
  return {
    createGroupConversation(
      title: string,
      memberIds: string[],
      opts?: { description?: string; avatarUrl?: string; avatarColor?: string }
    ): Conversation {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const uniqueIds = Array.from(new Set([db.me.id, ...memberIds]));
      const created: Conversation = {
        id: `conv-grp-${Date.now()}`,
        type: 'group',
        title: title.trim() || 'New Group',
        description: opts?.description?.trim() ?? '',
        avatarColor: opts?.avatarColor ?? '#1E40AF',
        avatarUrl: opts?.avatarUrl,
        inviteCode: `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        onlyAdminsCanSend: false,
        onlyAdminsCanEditInfo: true,
        onlyAdminsCanAdd: true,
        pinnedMessageId: null,
        members: uniqueIds.map((uid) => ({
          userId: uid,
          role: uid === db.me.id ? 'owner' : 'member',
          joinedAt: new Date().toISOString(),
        })),
        pinned: false,
        archived: false,
        unreadCount: 0,
        lastMessageText: `${db.me.displayName} created the group`,
        lastMessageAt: new Date().toISOString(),
      };
      db.conversations.unshift(created);
      ctx.pushSystemMessage(
        created.id,
        FEATURE_FLAGS.ENABLE_REAL_E2EE
          ? `${db.me.displayName} created "${created.title}" • E2EE group active`
          : `${db.me.displayName} created "${created.title}" • Demo encryption interface`
      );
      ctx.persist();

      if (configured && client) {
        void client
          .from('conversations')
          .insert({
            id: created.id,
            type: 'group',
            title: created.title,
            description: created.description ?? '',
            avatar_path: created.avatarUrl ?? null,
            avatar_color: created.avatarColor,
            invite_code: created.inviteCode,
            only_admins_can_send: created.onlyAdminsCanSend,
            only_admins_can_edit_info: created.onlyAdminsCanEditInfo,
            only_admins_can_add: created.onlyAdminsCanAdd,
            created_by: db.me.id,
          })
          .then(() =>
            client.from('conversation_members').insert(
              created.members.map((m) => ({
                conversation_id: created.id,
                user_id: m.userId,
                role: m.role,
              }))
            )
          );
      }

      return created;
    },

    updateGroupInfo(
      conversationId: string,
      patch: Partial<
        Pick<
          Conversation,
          'title' | 'description' | 'avatarUrl' | 'onlyAdminsCanSend' | 'onlyAdminsCanEditInfo' | 'onlyAdminsCanAdd'
        >
      >
    ): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
      if (!canPerformGroupAction(conv, db.me.id, 'edit_info')) {
        return { ok: false, error: 'Only group admins can edit group info' };
      }
      const prevTitle = conv.title;
      Object.assign(conv, patch);
      if (patch.title && patch.title !== prevTitle) {
        ctx.pushSystemMessage(
          conversationId,
          `${db.me.displayName} changed group name to "${patch.title}"`
        );
      }
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversations')
          .update({
            title: conv.title,
            description: conv.description ?? '',
            avatar_path: conv.avatarUrl ?? null,
            only_admins_can_send: conv.onlyAdminsCanSend,
            only_admins_can_edit_info: conv.onlyAdminsCanEditInfo,
            only_admins_can_add: conv.onlyAdminsCanAdd,
          })
          .eq('id', conversationId);
      }
      return { ok: true };
    },

    setGroupMemberRole(
      conversationId: string,
      userId: string,
      role: GroupRole
    ): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return { ok: false, error: 'Group not found' };
      if (!canPerformGroupAction(conv, db.me.id, 'change_role', userId)) {
        return { ok: false, error: 'Only the group owner can promote or demote admins' };
      }
      if (role === 'owner') return { ok: false, error: 'Cannot assign duplicate owner' };
      const member = conv.members.find((m) => m.userId === userId);
      if (!member) return { ok: false, error: 'Member not found' };
      member.role = role;
      const targetName = db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
      ctx.pushSystemMessage(
        conversationId,
        role === 'admin'
          ? `${db.me.displayName} made ${targetName} an admin`
          : `${db.me.displayName} removed admin role from ${targetName}`
      );
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .update({ role })
          .eq('conversation_id', conversationId)
          .eq('user_id', userId);
      }
      return { ok: true };
    },

    addGroupMember(
      conversationId: string,
      userId: string
    ): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return { ok: false, error: 'Group not found' };
      if (!canPerformGroupAction(conv, db.me.id, 'add_member')) {
        return { ok: false, error: 'Only group admins can add members' };
      }
      if (!conv.members.some((m) => m.userId === userId)) {
        const joinedAt = new Date().toISOString();
        conv.members.push({ userId, role: 'member', joinedAt });
        const addedName = db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
        ctx.pushSystemMessage(conversationId, `${db.me.displayName} added ${addedName}`);
        ctx.persist();
        if (configured && client) {
          void client.from('conversation_members').insert({
            conversation_id: conversationId,
            user_id: userId,
            role: 'member',
            joined_at: joinedAt,
          });
        }
      }
      return { ok: true };
    },

    removeGroupMember(
      conversationId: string,
      userId: string
    ): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return { ok: false, error: 'Group not found' };
      if (!canPerformGroupAction(conv, db.me.id, 'remove_member', userId)) {
        return { ok: false, error: 'Insufficient permissions to remove this member' };
      }
      const targetName = db.profiles.find((p) => p.id === userId)?.displayName ?? 'Member';
      conv.members = conv.members.filter((m) => m.userId !== userId);
      ctx.pushSystemMessage(
        conversationId,
        userId === db.me.id
          ? `${db.me.displayName} left`
          : `${db.me.displayName} removed ${targetName}`
      );
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .delete()
          .eq('conversation_id', conversationId)
          .eq('user_id', userId);
      }
      return { ok: true };
    },

    leaveGroup(conversationId: string): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
      const selfMember = conv.members.find((m) => m.userId === db.me.id);
      if (!selfMember) return { ok: false, error: 'Not a member' };
      conv.members = conv.members.filter((m) => m.userId !== db.me.id);
      if (selfMember.role === 'owner' && conv.members.length > 0) {
        const nextOwner = conv.members.find((m) => m.role === 'admin') ?? conv.members[0];
        if (nextOwner) nextOwner.role = 'owner';
      }
      ctx.pushSystemMessage(conversationId, `${db.me.displayName} left`);
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversation_members')
          .delete()
          .eq('conversation_id', conversationId)
          .eq('user_id', db.me.id);
      }
      return { ok: true };
    },

    deleteGroup(conversationId: string): { ok: boolean; error?: string } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv || conv.type !== 'group') return { ok: false, error: 'Group not found' };
      if (!canPerformGroupAction(conv, db.me.id, 'delete_group')) {
        return { ok: false, error: 'Only the group owner can delete this group' };
      }
      db.conversations = db.conversations.filter((c) => c.id !== conversationId);
      db.messages = db.messages.filter((m) => m.conversationId !== conversationId);
      ctx.persist();
      if (configured && client) {
        void client.from('conversations').delete().eq('id', conversationId);
      }
      return { ok: true };
    },

    resetGroupInviteCode(conversationId: string): string {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) return '';
      if (!canPerformGroupAction(conv, db.me.id, 'reset_invite')) {
        return conv.inviteCode || '';
      }
      conv.inviteCode = `NOVA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      ctx.persist();
      if (configured && client) {
        void client
          .from('conversations')
          .update({ invite_code: conv.inviteCode })
          .eq('id', conversationId);
        void client.from('group_invites').insert({
          conversation_id: conversationId,
          code: conv.inviteCode,
          created_by: db.me.id,
        });
      }
      return conv.inviteCode;
    },
  };
}
