import { useEffect, useRef, useState, useCallback } from 'react';
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { WebRTCMessage } from '../types/photobooth';

export function useWebRTC(localStream: MediaStream | null) {
  const [peerId, setPeerId] = useState<string>('');
  const [remotePeerId, setRemotePeerId] = useState<string>('');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isHost, setIsHost] = useState<boolean>(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [statusText, setStatusText] = useState<string>('Hazır');

  const peerRef = useRef<Peer | null>(null);
  const dataConnRef = useRef<DataConnection | null>(null);
  const mediaConnRef = useRef<MediaConnection | null>(null);
  const messageCallbackRef = useRef<((msg: WebRTCMessage) => void) | null>(null);
  const localStreamRef = useRef<MediaStream | null>(localStream);

  // Keep localStreamRef in sync
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  // Initialize Peer
  const initPeer = useCallback((customId?: string) => {
    if (peerRef.current) {
      peerRef.current.destroy();
    }

    const id = customId || `booth-${Math.random().toString(36).substring(2, 8)}`;
    setStatusText('Bağlantı kuruluyor...');
    setIsHost(true);

    const peer = new Peer(id, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' },
        ],
      },
    });

    peer.on('open', (id) => {
      setPeerId(id);
      setStatusText('Oda hazır. Arkadaşını davet et!');
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
      setStatusText(`Bağlantı hatası: ${err.type}`);
    });

    // Handle incoming data connection
    peer.on('connection', (conn) => {
      setupDataConnection(conn);
    });

    // Handle incoming media call with latest stream (video + audio)
    peer.on('call', (call) => {
      const streamToSend = localStreamRef.current;
      if (streamToSend) {
        call.answer(streamToSend);
      } else {
        call.answer();
      }
      setupMediaCall(call);
    });

    peerRef.current = peer;
    return id;
  }, []);

  // Setup data connection handlers
  const setupDataConnection = (conn: DataConnection) => {
    dataConnRef.current = conn;
    setRemotePeerId(conn.peer);

    conn.on('open', () => {
      setIsConnected(true);
      setStatusText('Bağlantı başarılı! 2 kişi online.');
    });

    conn.on('data', (data) => {
      const msg = data as WebRTCMessage;
      if (messageCallbackRef.current) {
        messageCallbackRef.current(msg);
      }
    });

    conn.on('close', () => {
      setIsConnected(false);
      setRemoteStream(null);
      setStatusText('Arkadaşının bağlantısı koptu.');
    });

    conn.on('error', (err) => {
      console.error('Data connection error:', err);
    });
  };

  // Setup media call handlers
  const setupMediaCall = (call: MediaConnection) => {
    mediaConnRef.current = call;

    call.on('stream', (stream) => {
      setRemoteStream(stream);
    });

    call.on('close', () => {
      setRemoteStream(null);
    });
  };

  // Connect to a remote room (join)
  const joinRoom = useCallback(
    (targetPeerId: string) => {
      if (!peerRef.current) return;
      setStatusText('Odaya bağlanılıyor...');
      setIsHost(false);

      // Connect data channel
      const conn = peerRef.current.connect(targetPeerId, { reliable: true });
      setupDataConnection(conn);

      // Call media stream
      if (localStream) {
        const call = peerRef.current.call(targetPeerId, localStream);
        setupMediaCall(call);
      }
    },
    [localStream]
  );

  // Send message over WebRTC data channel
  const sendMessage = useCallback((msg: WebRTCMessage) => {
    if (dataConnRef.current && dataConnRef.current.open) {
      dataConnRef.current.send(msg);
    }
  }, []);

  // Register listener for incoming WebRTC messages
  const onMessage = useCallback((cb: (msg: WebRTCMessage) => void) => {
    messageCallbackRef.current = cb;
  }, []);

  // Update media stream when localStream changes (e.g. mic audio added)
  useEffect(() => {
    if (localStream && peerRef.current && remotePeerId) {
      if (mediaConnRef.current && (mediaConnRef.current as unknown as { peerConnection?: RTCPeerConnection }).peerConnection) {
        const pc = (mediaConnRef.current as unknown as { peerConnection: RTCPeerConnection }).peerConnection;
        const senders = pc.getSenders();
        localStream.getTracks().forEach((track) => {
          const existingSender = senders.find((s) => s.track?.kind === track.kind);
          if (existingSender) {
            existingSender.replaceTrack(track).catch(console.warn);
          } else {
            try {
              pc.addTrack(track, localStream);
            } catch (e) {
              console.warn('pc.addTrack error:', e);
            }
          }
        });
      } else if (!mediaConnRef.current && isConnected) {
        const call = peerRef.current.call(remotePeerId, localStream);
        setupMediaCall(call);
      }
    }
  }, [localStream, remotePeerId, isConnected]);

  // Replace only the outgoing video track (e.g., to stream AR-composited canvas to peer)
  const replaceVideoTrack = useCallback((newVideoTrack: MediaStreamTrack | null) => {
    if (!newVideoTrack || !mediaConnRef.current) return;
    const pc = (mediaConnRef.current as unknown as { peerConnection?: RTCPeerConnection })
      .peerConnection;
    if (!pc) return;
    const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender) {
      videoSender.replaceTrack(newVideoTrack).catch((err) => {
        console.warn('replaceVideoTrack error:', err);
      });
    }
  }, []);

  // Clean up
  useEffect(() => {
    return () => {
      if (dataConnRef.current) dataConnRef.current.close();
      if (mediaConnRef.current) mediaConnRef.current.close();
      if (peerRef.current) peerRef.current.destroy();
    };
  }, []);

  return {
    peerId,
    remotePeerId,
    isConnected,
    isHost,
    setIsHost,
    remoteStream,
    statusText,
    initPeer,
    joinRoom,
    sendMessage,
    onMessage,
    replaceVideoTrack,
  };
}
