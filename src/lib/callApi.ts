import {
  getMastiBaseCallSignals,
  initiateMastiBaseCall,
  sendMastiBaseCallSignal,
  updateMastiBaseCallStatus,
} from './mastiBase';

export interface CallSessionMeta {
  callId: string;
  remoteCallId?: string;
  myId: string;
  peerId: string;
  kind: 'audio' | 'video';
  isCaller: boolean;
  pendingOffer?: RTCSessionDescriptionInit | any;
  pendingCandidates?: any[];
}

const callSessions = new Map<string, CallSessionMeta>();
const handledInviteCallIds = new Set<string>();

export const getCallSessionMeta = (callId?: string | null): CallSessionMeta | undefined => {
  if (!callId) return undefined;
  return callSessions.get(String(callId));
};

export const createCall = async (callData: any) => {
  const localId = String(callData?.id || `call_${Date.now()}`);
  const callerId = String(callData?.callerId || '').trim();
  const callerName = String(callData?.callerName || 'Masti User').trim();
  const callerAvatar = String(callData?.callerAvatar || '').trim();
  const receiverId = String(callData?.calleeId || callData?.receiverId || '').trim();
  const kind: 'audio' | 'video' = callData?.kind === 'audio' || callData?.type === 'audio' ? 'audio' : 'video';

  let remoteCallId = localId;
  if (receiverId) {
    const res = await initiateMastiBaseCall({
      receiverId,
      receiverName: String(callData?.calleeName || callData?.receiverName || receiverId),
      callType: kind,
    });
    if (res?.callId || res?.id || res?.data?.callId || res?.data?.id) {
      remoteCallId = String(res?.callId || res?.id || res?.data?.callId || res?.data?.id);
    }
    if (callerId) {
      void sendMastiBaseCallSignal({
        senderId: callerId,
        receiverId,
        type: 'offer',
        payload: {
          callInvite: true,
          callId: localId,
          remoteCallId,
          callerId,
          callerName,
          callerAvatar,
          kind,
        },
      }).catch(() => {});
    }
  }

  callSessions.set(localId, {
    callId: localId,
    remoteCallId,
    myId: callerId,
    peerId: receiverId,
    kind,
    isCaller: true,
  });

  return {
    id: localId,
    remoteCallId,
    callerId,
    callerName,
    callerAvatar,
    receiverId,
    type: kind,
    kind,
    status: 'ringing',
    createdAt: new Date().toISOString(),
  };
};

export const getIncomingCalls = async (
  receiverId: string,
  onCall?: (call: any) => void,
): Promise<any[]> => {
  const myId = String(receiverId || '').trim();
  if (!myId || myId === 'guest') return [];

  try {
    const signals = await getMastiBaseCallSignals(myId);
    if (!Array.isArray(signals) || signals.length === 0) return [];

    const incomingCalls: any[] = [];
    for (const sig of signals) {
      const payload = sig?.payload && typeof sig.payload === 'object' ? sig.payload : {};
      const isInviteOrOffer =
        payload.callInvite === true ||
        (sig?.type === 'offer' && (payload.sdp || payload.type === 'offer' || sig?.sdp));
      if (!isInviteOrOffer) continue;

      const callId = String(payload.callId || sig?.callId || sig?.id || '').trim();
      const callerId = String(payload.callerId || sig?.senderId || '').trim();
      if (!callId || !callerId || callerId === myId || handledInviteCallIds.has(callId)) continue;

      const existing = callSessions.get(callId);
      const kind: 'audio' | 'video' =
        payload.kind === 'audio' || sig?.callType === 'audio' ? 'audio' : 'video';

      const nextMeta: CallSessionMeta = {
        callId,
        remoteCallId: String(payload.remoteCallId || existing?.remoteCallId || callId),
        myId,
        peerId: callerId,
        kind,
        isCaller: false,
        pendingOffer: payload.sdp ? payload.sdp : (payload.type === 'offer' ? payload : existing?.pendingOffer),
        pendingCandidates: existing?.pendingCandidates || [],
      };
      callSessions.set(callId, nextMeta);

      const callObj = {
        id: callId,
        remoteCallId: nextMeta.remoteCallId,
        callerId,
        callerName: String(payload.callerName || sig?.senderName || callerId),
        callerAvatar: String(payload.callerAvatar || sig?.senderAvatar || ''),
        kind,
        status: 'ringing',
      };
      incomingCalls.push(callObj);
      if (typeof onCall === 'function') {
        try {
          onCall(callObj);
        } catch {}
      }
    }

    return incomingCalls;
  } catch {
    return [];
  }
};

export const updateCall = async (callId: string, updates: any) => {
  const id = String(callId || '').trim();
  const rawStatus = String(updates?.status || '').toLowerCase();
  const meta = callSessions.get(id);
  const remoteId = meta?.remoteCallId || id;

  if (rawStatus === 'ended' || rawStatus === 'declined' || rawStatus === 'blocked') {
    handledInviteCallIds.add(id);
    if (meta?.myId && meta?.peerId) {
      void sendMastiBaseCallSignal({
        senderId: meta.myId,
        receiverId: meta.peerId,
        type: 'answer',
        payload: { callEnded: true, callId: id, status: rawStatus },
      }).catch(() => {});
    }
    callSessions.delete(id);
  } else if (rawStatus === 'active' || rawStatus === 'connected') {
    handledInviteCallIds.add(id);
  }

  if (remoteId) {
    const mappedStatus: 'connected' | 'ended' =
      rawStatus === 'active' || rawStatus === 'connected' ? 'connected' : 'ended';
    await updateMastiBaseCallStatus({
      callId: remoteId,
      status: mappedStatus,
    }).catch(() => {});
  }

  return {
    id,
    ...updates,
  };
};
