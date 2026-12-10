import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCallSessionMeta } from '../lib/callApi';
import { getMastiBaseCallSignals, sendMastiBaseCallSignal } from '../lib/mastiBase';

interface WebRTCCallViewProps {
  call?: any;
  callId?: string;
  kind?: 'audio' | 'video';
  isCaller?: boolean;
  muted?: boolean;
  cameraEnabled?: boolean;
  cameraFacing?: 'user' | 'environment';
  onConnected?: () => void;
  onEnded?: () => void;
  onEndCall?: () => void;
  isVideo?: boolean;
  style?: any;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export default function WebRTCCallView({
  call,
  callId,
  kind,
  isCaller,
  muted = false,
  cameraEnabled = true,
  cameraFacing = 'user',
  onConnected,
  onEnded,
  onEndCall,
  isVideo = false,
  style,
}: WebRTCCallViewProps) {
  const effectiveKind: 'audio' | 'video' = kind || (isVideo ? 'video' : 'audio');
  const effectiveEnd = onEnded || onEndCall;

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const processedSignalKeysRef = useRef<Set<string>>(new Set());
  const connectedNotifiedRef = useRef(false);
  const endedNotifiedRef = useRef(false);

  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const onConnectedRef = useRef(onConnected);
  const onEndedRef = useRef(effectiveEnd);
  onConnectedRef.current = onConnected;
  onEndedRef.current = effectiveEnd;

  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }, [muted]);

  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = Boolean(cameraEnabled);
    });
  }, [cameraEnabled]);

  useEffect(() => {
    const activeId = String(callId || call?.id || '').trim();
    if (!activeId || typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      return;
    }

    let disposed = false;
    const session = getCallSessionMeta(activeId);
    const myId = session?.myId || '';
    const peerId = session?.peerId || '';
    const callerFlag = typeof isCaller === 'boolean' ? isCaller : Boolean(session?.isCaller);

    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    pc.ontrack = (event) => {
      const streams = event.streams && event.streams.length > 0 ? event.streams : [new MediaStream([event.track])];
      streams[0].getTracks().forEach((track) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      });
      if (event.track.kind === 'video') {
        setHasRemoteVideo(true);
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
      if (!connectedNotifiedRef.current) {
        connectedNotifiedRef.current = true;
        onConnectedRef.current?.();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !connectedNotifiedRef.current) {
        connectedNotifiedRef.current = true;
        onConnectedRef.current?.();
      } else if ((pc.connectionState === 'failed' || pc.connectionState === 'closed') && !disposed && !endedNotifiedRef.current) {
        endedNotifiedRef.current = true;
        onEndedRef.current?.();
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || !myId || !peerId) return;
      void sendMastiBaseCallSignal({
        senderId: myId,
        receiverId: peerId,
        type: 'candidate',
        payload: {
          callId: activeId,
          candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate,
        },
      });
    };

    const startMediaAndSignaling = async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: effectiveKind === 'video' ? { facingMode: cameraFacing } : false,
          });
          if (disposed) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          stream.getAudioTracks().forEach((t) => {
            t.enabled = !muted;
          });
          stream.getVideoTracks().forEach((t) => {
            t.enabled = Boolean(cameraEnabled);
          });
          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
          });
          if (localVideoRef.current && effectiveKind === 'video') {
            localVideoRef.current.srcObject = stream;
          }
        }
      } catch (err) {
        console.warn('[WebRTC] Could not access camera/mic:', err);
      }

      if (disposed || !myId || !peerId) return;

      if (callerFlag) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendMastiBaseCallSignal({
            senderId: myId,
            receiverId: peerId,
            type: 'offer',
            payload: {
              callId: activeId,
              sdp: offer,
            },
          });
        } catch (err) {
          console.warn('[WebRTC] Failed to create/send offer:', err);
        }
      } else if (session?.pendingOffer?.sdp) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(session.pendingOffer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendMastiBaseCallSignal({
            senderId: myId,
            receiverId: peerId,
            type: 'answer',
            payload: {
              callId: activeId,
              sdp: answer,
            },
          });
        } catch (err) {
          console.warn('[WebRTC] Failed to handle pending offer:', err);
        }
      }
    };

    void startMediaAndSignaling();

    const pollSignals = async () => {
      if (disposed || !myId) return;
      try {
        const signals = await getMastiBaseCallSignals(myId);
        if (!Array.isArray(signals) || disposed) return;
        for (const sig of signals) {
          const payload = sig?.payload && typeof sig.payload === 'object' ? sig.payload : {};
          if (payload.callId && String(payload.callId) !== activeId) continue;

          const sigKey = String(
            sig?.id || `${sig?.type}_${payload?.sdp?.type || ''}_${payload?.candidate?.candidate || ''}_${payload?.callEnded || ''}`,
          );
          if (processedSignalKeysRef.current.has(sigKey)) continue;
          processedSignalKeysRef.current.add(sigKey);

          if (payload.callEnded) {
            if (!endedNotifiedRef.current) {
              endedNotifiedRef.current = true;
              onEndedRef.current?.();
            }
            return;
          }

          if (sig?.type === 'offer' && payload?.sdp && !callerFlag) {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (peerId) {
                await sendMastiBaseCallSignal({
                  senderId: myId,
                  receiverId: peerId,
                  type: 'answer',
                  payload: { callId: activeId, sdp: answer },
                });
              }
            }
          } else if (sig?.type === 'answer' && payload?.sdp && callerFlag) {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            }
          } else if (sig?.type === 'candidate' && payload?.candidate) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } catch {}
          }
        }
      } catch {}
    };

    const timer = setInterval(() => {
      void pollSignals();
    }, 1500);

    return () => {
      disposed = true;
      clearInterval(timer);
      try {
        pc.close();
      } catch {}
      pcRef.current = null;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      remoteStreamRef.current = null;
    };
  }, [callId, call?.id, effectiveKind, isCaller, cameraFacing]);

  if (callId && !call) {
    return (
      <View style={[styles.embeddedContainer, style]}>
        <audio ref={remoteAudioRef as any} autoPlay playsInline style={{ display: 'none' }} />
        {effectiveKind === 'video' && (
          <>
            <video
              ref={remoteVideoRef as any}
              autoPlay
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: hasRemoteVideo ? 1 : 0,
              }}
            />
            {cameraEnabled && (
              <video
                ref={localVideoRef as any}
                autoPlay
                muted
                playsInline
                style={{
                  position: 'absolute',
                  top: 40,
                  right: 16,
                  width: 110,
                  height: 160,
                  borderRadius: 14,
                  objectFit: 'cover',
                  zIndex: 2,
                }}
              />
            )}
          </>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <audio ref={remoteAudioRef as any} autoPlay playsInline style={{ display: 'none' }} />
      <View style={styles.callerInfo}>
        <Image
          source={{
            uri:
              call?.callerAvatar ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          }}
          style={styles.avatar}
        />
        <Text style={styles.callerName}>{call?.callerName || 'Masti Friend'}</Text>
        <Text style={styles.callStatus}>{effectiveKind === 'video' ? 'Video Call Connected' : 'Voice Call Connected'}</Text>
      </View>
      <View style={styles.controls}>
        <TouchableOpacity style={styles.endCallBtn} onPress={effectiveEnd}>
          <Ionicons name="call" size={28} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  embeddedContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#050510',
    overflow: 'hidden',
  },
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0c0d14',
    zIndex: 999999,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 80,
  },
  callerInfo: { alignItems: 'center' },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#FE2C55',
    marginBottom: 20,
  },
  callerName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  callStatus: {
    fontSize: 14,
    color: '#22c55e',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  endCallBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '135deg' }],
  },
});
