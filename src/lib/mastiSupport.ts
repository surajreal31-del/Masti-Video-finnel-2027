import {
  MASTI_BASE_URL,
  mastiFetch,
  unwrapMastiResponse,
} from '../services/mastiApi';
import { getMastiBaseAuthHeaders } from './mastiBase';

export interface SupportChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  isStaff?: boolean;
  isMine: boolean;
  historySynced?: boolean;
  directChatSynced?: boolean;
}

export interface SupportIdentity {
  userId: string;
  appUserId: string;
  senderId: string;
  senderName: string;
  name: string;
  email: string;
}

const SUPPORT_DEFAULT_WELCOME: SupportChatMessage = {
  id: 'sup_welcome',
  senderId: 'masti_support',
  senderName: 'Masti Support Team',
  text: 'Namaste! How can we assist you with your Masti account today?',
  createdAt: new Date().toISOString(),
  isStaff: true,
  isMine: false,
};

export const getSupportIdentity = async (user?: any): Promise<SupportIdentity> => {
  const currentUser = user || {};
  const uid = String(currentUser?.uid || currentUser?.accountId || currentUser?.id || '').trim() || 'guest_user';
  const uname = String(currentUser?.displayName || currentUser?.name || 'Masti User').trim();
  const headers = getMastiBaseAuthHeaders();
  const resolvedId = uid !== 'guest_user' ? uid : String(headers['x-user-id'] || 'guest_user');
  return {
    userId: resolvedId,
    appUserId: resolvedId,
    senderId: resolvedId,
    senderName: uname,
    name: uname,
    email: String(currentUser?.email || '').trim(),
  };
};

const normalizeTicketToMessages = (ticket: any, identity: SupportIdentity): SupportChatMessage[] => {
  if (!ticket || typeof ticket !== 'object') return [];
  const list: SupportChatMessage[] = [];
  const tId = String(ticket.id || ticket._id || ticket.ticketId || Date.now());
  const created = String(ticket.createdAt || ticket.updatedAt || new Date().toISOString());
  const subjectOrMsg = String(
    ticket.message || ticket.description || ticket.text || ticket.subject || '',
  ).trim();

  if (subjectOrMsg) {
    list.push({
      id: `tkt_msg_${tId}`,
      senderId: identity.senderId,
      senderName: identity.senderName || 'You',
      text: subjectOrMsg,
      createdAt: created,
      isStaff: false,
      isMine: true,
      historySynced: true,
      directChatSynced: true,
    });
  }

  const replies = Array.isArray(ticket.replies)
    ? ticket.replies
    : Array.isArray(ticket.messages)
      ? ticket.messages
      : [];
  replies.forEach((r: any, idx: number) => {
    const rText = String(r?.text || r?.message || r?.body || '').trim();
    if (!rText) return;
    const isStaff = Boolean(r?.isStaff || r?.fromAdmin || r?.senderRole === 'admin' || r?.senderId === 'masti_support');
    list.push({
      id: String(r?.id || r?._id || `tkt_rep_${tId}_${idx}`),
      senderId: isStaff ? 'masti_support' : String(r?.senderId || identity.senderId),
      senderName: isStaff ? 'Masti Support Team' : String(r?.senderName || identity.senderName || 'You'),
      text: rText,
      createdAt: String(r?.createdAt || created),
      isStaff,
      isMine: !isStaff,
      historySynced: true,
      directChatSynced: true,
    });
  });

  if (ticket.adminReply && typeof ticket.adminReply === 'string' && ticket.adminReply.trim()) {
    list.push({
      id: `tkt_admin_${tId}`,
      senderId: 'masti_support',
      senderName: 'Masti Support Team',
      text: ticket.adminReply.trim(),
      createdAt: String(ticket.updatedAt || created),
      isStaff: true,
      isMine: false,
      historySynced: true,
      directChatSynced: true,
    });
  }

  return list;
};

export const getSupportConversation = async (identity: SupportIdentity): Promise<SupportChatMessage[]> => {
  try {
    const res = await mastiFetch('/api/v1/social/support/tickets', {
      method: 'GET',
      headers: getMastiBaseAuthHeaders(
        identity?.email || identity?.userId
          ? { 'x-user-id': identity.email || identity.userId }
          : {},
      ),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      const unwrapped = unwrapMastiResponse<any>(json);
      const tickets: any[] = Array.isArray(unwrapped)
        ? unwrapped
        : Array.isArray(json?.tickets)
          ? json.tickets
          : Array.isArray(unwrapped?.tickets)
            ? unwrapped.tickets
            : Array.isArray(json?.data)
              ? json.data
              : [];
      const msgs = tickets.flatMap((t) => normalizeTicketToMessages(t, identity));
      if (msgs.length > 0) {
        return [SUPPORT_DEFAULT_WELCOME, ...msgs];
      }
    }
  } catch (err) {
    console.warn('[MastiSupport] Could not fetch support tickets:', err);
  }
  return [SUPPORT_DEFAULT_WELCOME];
};

export const sendSupportChatMessage = async (
  identity: SupportIdentity,
  text: string,
): Promise<SupportChatMessage> => {
  const cleanText = String(text || '').trim();
  const fallbackMsg: SupportChatMessage = {
    id: `sup_${Date.now()}`,
    senderId: identity?.senderId || 'user',
    senderName: identity?.senderName || 'You',
    text: cleanText,
    createdAt: new Date().toISOString(),
    isStaff: false,
    isMine: true,
    historySynced: false,
    directChatSynced: false,
  };
  if (!cleanText) return fallbackMsg;

  try {
    const res = await mastiFetch('/api/v1/social/support/ticket', {
      method: 'POST',
      headers: getMastiBaseAuthHeaders(
        identity?.email || identity?.userId
          ? { 'x-user-id': identity.email || identity.userId }
          : {},
      ),
      body: JSON.stringify({
        userId: identity?.userId,
        email: identity?.email,
        name: identity?.name,
        subject: 'Support Chat Message',
        message: cleanText,
        description: cleanText,
        category: 'support_chat',
      }),
    });
    const json = await res.json().catch(() => null);
    const synced = Boolean(res.ok && json?.success !== false);
    const createdId = String(
      json?.ticketId || json?.ticket?.id || json?.data?.id || json?.id || fallbackMsg.id,
    );
    return {
      ...fallbackMsg,
      id: createdId,
      historySynced: synced,
      directChatSynced: synced,
    };
  } catch {
    return fallbackMsg;
  }
};

export const submitSupportBugReport = async (
  identityOrReport: SupportIdentity | string | any,
  reportText?: string,
  options?: { ticketAlreadyDelivered?: boolean; historyAlreadySynced?: boolean },
) => {
  const isIdentityFirst =
    typeof identityOrReport === 'object' &&
    identityOrReport !== null &&
    ('senderId' in identityOrReport || 'appUserId' in identityOrReport || 'userId' in identityOrReport);
  const identity: SupportIdentity | null = isIdentityFirst ? identityOrReport : null;
  const description = String(
    isIdentityFirst ? (reportText ?? '') : (typeof identityOrReport === 'string' ? identityOrReport : identityOrReport?.description || identityOrReport?.message || ''),
  ).trim();

  if (options?.ticketAlreadyDelivered) {
    return {
      success: true,
      ticketId: 'TKT-DELIVERED',
      report: description,
      ticketDelivered: true,
      historySynced: Boolean(options?.historyAlreadySynced ?? true),
      directChatSynced: true,
    };
  }

  try {
    const extraHeaders =
      identity?.email || identity?.userId
        ? { 'x-user-id': identity.email || identity.userId }
        : {};
    const res = await mastiFetch(`${MASTI_BASE_URL}/api/v1/social/support/ticket`, {
      method: 'POST',
      headers: getMastiBaseAuthHeaders(extraHeaders),
      body: JSON.stringify({
        userId: identity?.userId,
        email: identity?.email,
        name: identity?.name,
        subject: 'Bug Report',
        message: description,
        description,
        category: 'bug_report',
      }),
    });
    const json = await res.json().catch(() => null);
    const ok = Boolean(res.ok && json?.success !== false);
    const ticketId = String(
      json?.ticketId || json?.ticket?.id || json?.data?.id || json?.id || `TKT-${Date.now().toString().slice(-6)}`,
    );
    return {
      success: ok,
      ticketId,
      report: description,
      ticketDelivered: ok,
      historySynced: ok,
      directChatSynced: ok,
    };
  } catch (err) {
    console.warn('[MastiSupport] Bug report submission failed:', err);
    return {
      success: false,
      ticketId: '',
      report: description,
      ticketDelivered: false,
      historySynced: false,
      directChatSynced: false,
    };
  }
};
