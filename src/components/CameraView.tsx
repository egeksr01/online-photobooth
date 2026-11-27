import { useRef, useEffect, useState, useCallback } from 'react';
import {
  Camera,
  Zap,
  ZapOff,
  Users,
  User,
  Mic,
  MicOff,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { playCountdownBeep, playShutterSound } from '../utils/soundEffects';
import { useFaceLandmarker } from '../hooks/useFaceLandmarker';
import { useHandLandmarker } from '../hooks/useHandLandmarker';
import { AR3DRenderer, is3DEffect } from '../utils/ar3D';
import {
  FACE_EFFECTS,
  drawFaceEffects,
  drawHandHeart,
  smoothLandmarks,
  type FaceLandmark,
} from '../utils/faceEffects';
import type { PhotoboothMode, FaceEffectId, WebRTCMessage } from '../types/photobooth';

interface CameraViewProps {
  mode: PhotoboothMode;
  onModeChange: (mode: PhotoboothMode) => void;
  onOpenDuoModal: () => void;
  isDuoConnected: boolean;
  remoteStream: MediaStream | null;
  onPhotosComplete: (photos: string[]) => void;
  onTriggerCaptureBroadcast?: () => void;
  onLocalStreamChange?: (stream: MediaStream | null) => void;
  isHost?: boolean;
  onSendMessage?: (msg: WebRTCMessage) => void;
  onReplaceVideoTrack?: (track: MediaStreamTrack | null) => void;
  incomingSyncMsg?: { msg: WebRTCMessage; seq: number } | null;
  existingPhotos?: string[];
  retakeHalf?: 'all' | 'first' | 'second' | null;
}


export const CameraView: React.FC<CameraViewProps> = ({
  mode,
  onModeChange,
  onOpenDuoModal,
  isDuoConnected,
  remoteStream,
  onPhotosComplete,
  onTriggerCaptureBroadcast,
  onLocalStreamChange,
  isHost: _isHost,
  onSendMessage,
  onReplaceVideoTrack,
  incomingSyncMsg,
  existingPhotos = [],
  retakeHalf = null,
}: CameraViewProps) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localOverlayRef = useRef<HTMLCanvasElement>(null);
  const webrtcCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webrtcStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const localLandmarksRef = useRef<FaceLandmark[][]>([]);
  const localMatricesRef = useRef<Float32Array[]>([]);
  const ar3DRef = useRef<AR3DRenderer | null>(null);
  const lastHandsRef = useRef<any>(null);
  const missingHandsFramesRef = useRef(0);
  const gestureActiveRef = useRef(false);
  const gestureMissRef = useRef(0);
  const flashOverlayRef = useRef<HTMLDivElement>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isFlashEnabled, setIsFlashEnabled] = useState<boolean>(true);
  const [activeEffect, setActiveEffect] = useState<FaceEffectId>('none');
  const activeEffectRef = useRef<FaceEffectId>('none');
  activeEffectRef.current = activeEffect;

  const { isModelLoading, modelError, isReady: isFaceModelReady, detectForVideo } =
    useFaceLandmarker(activeEffect !== 'none');
  const {
    isModelLoading: isHandModelLoading,
    modelError: handModelError,
    detectForVideo: detectHandsForVideo,
  } = useHandLandmarker(activeEffect === 'hearteyes');

  // Capture sequence state (4+4 = 8 total shots)
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [currentShot, setCurrentShot] = useState<number>(0); // 1 to 8
  const [totalTargetShots, setTotalTargetShots] = useState<number>(8);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [capturedPhotos, setCapturedPhotos] = useState<string[]>(() =>
    existingPhotos.length > 0 ? [...existingPhotos] : []
  );
  const [statusMessage, setStatusMessage] = useState<string>('Hazır');

  // Start Front Camera directly
  const startCamera = useCallback(async () => {
    // 1. Insecure HTTP check on mobile
    if (typeof window !== 'undefined' && (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)) {
      setHasCameraPermission(false);
      if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
        setErrorMessage('Mobil tarayıcılarda kamera için HTTPS (Vercel) bağlantısı şarttır. Lütfen Vercel linkiniz üzerinden (https://) açınız.');
      } else {
        setErrorMessage('Tarayıcınız kamera API desteği sunmuyor veya engellenmiş.');
      }
      return;
    }

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      let stream: MediaStream | null = null;

      // Tier 1: Front camera (user) with ideal 720p constraints
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (e1) {
        console.warn('Tier 1 front camera failed, trying Tier 2:', e1);
        try {
          // Tier 2: Plain facingMode 'user'
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user' },
            audio: false,
          });
        } catch (e2) {
          console.warn('Tier 2 failed, falling back to basic video:', e2);
          // Tier 3: Basic video
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      if (!stream) {
        throw new Error('Kamera akışı başlatılamadı.');
      }

      // If duo mode, try to gracefully attach audio without breaking video
      if (mode === 'duo') {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const audioTrack = audioStream.getAudioTracks()[0];
          if (audioTrack) {
            stream.addTrack(audioTrack);
          }
        } catch (audioErr) {
          console.warn('Microphone permission ignored or denied:', audioErr);
        }
      }

      streamRef.current = stream;
      setLocalStream(stream);
      if (onLocalStreamChange) {
        onLocalStreamChange(stream);
      }
      setHasCameraPermission(true);
      setErrorMessage('');

      if (localVideoRef.current) {
        const v = localVideoRef.current;
        v.srcObject = stream;
        v.muted = true;
        v.playsInline = true;
        v.setAttribute('playsinline', 'true');
        v.setAttribute('webkit-playsinline', 'true');
        v.onloadedmetadata = () => {
          v.play().catch((playErr) => console.log('Autoplay handled:', playErr));
        };
      }
    } catch (err: unknown) {
      console.error('Kamera erişim hatası:', err);
      setHasCameraPermission(false);
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage('Kamera izni reddedildi. Tarayıcınızın kilit/site ayarlarından kamera iznine "İzin Ver" deyiniz.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage('Cihazınızda kullanılabilir kamera bulunamadı.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setErrorMessage('Kamera şu an başka bir uygulama (Instagram, WhatsApp vb.) tarafından kullanılıyor.');
      } else if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
        setErrorMessage('Mobil cihazlarda kamera açmak için HTTPS bağlantısı şarttır. Lütfen Vercel linkiniz üzerinden açınız.');
      } else {
        setErrorMessage('Kamera başlatılamadı. Lütfen sayfayı yenileyip izin verin.');
      }
    }
  }, [mode, onLocalStreamChange]);

  // Initial camera startup
  useEffect(() => {
    startCamera();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [startCamera]);

  // Dedicated effect to bind localStream to video element whenever DOM mounts or stream changes
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video || !localStream) return;

    video.srcObject = localStream;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');

    const handleLoadedMetadata = () => {
      video.play().catch((playErr) => console.log('Video play deferred:', playErr));
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    if (video.readyState >= 1) {
      video.play().catch((playErr) => console.log('Video play deferred:', playErr));
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
    };
  }, [localStream, hasCameraPermission, mode, isDuoConnected]);

  // Sync remote video AND dedicated audio stream
  useEffect(() => {
    if (remoteStream) {
      if (remoteVideoRef.current) {
        const v = remoteVideoRef.current;
        v.srcObject = remoteStream;
        v.playsInline = true;
        v.setAttribute('playsinline', 'true');
        v.setAttribute('webkit-playsinline', 'true');
        v.onloadedmetadata = () => {
          v.play().catch((e) => console.log('Remote video play error:', e));
        };
      }
      if (remoteAudioRef.current) {
        const a = remoteAudioRef.current;
        a.srcObject = remoteStream;
        a.muted = false;
        a.volume = 1.0;
        a.play().catch((err) => {
          console.log('Remote audio play waiting for user gesture:', err);
        });
      }
    }
  }, [remoteStream]);

  // Ensure microphone audio is attached to localStream in Duo mode
  useEffect(() => {
    if (mode === 'duo' && localStream) {
      const hasAudio = localStream.getAudioTracks().length > 0;
      if (!hasAudio) {
        navigator.mediaDevices
          .getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          })
          .then((audioStream) => {
            const audioTrack = audioStream.getAudioTracks()[0];
            if (audioTrack && streamRef.current) {
              streamRef.current.addTrack(audioTrack);
              const updated = new MediaStream(streamRef.current.getTracks());
              setLocalStream(updated);
              if (onLocalStreamChange) {
                onLocalStreamChange(updated);
              }
              setIsMicMuted(false);
            }
          })
          .catch((err) => {
            console.warn('Microphone error in Duo mode:', err);
          });
      }
    }
  }, [mode, localStream, onLocalStreamChange]);

  // Toggle microphone
  const toggleMic = async () => {
    if (!localStream) return;
    const existingAudio = localStream.getAudioTracks()[0];
    if (existingAudio) {
      existingAudio.enabled = !existingAudio.enabled;
      setIsMicMuted(!existingAudio.enabled);
    } else {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        const audioTrack = audioStream.getAudioTracks()[0];
        if (audioTrack && streamRef.current) {
          streamRef.current.addTrack(audioTrack);
          const updated = new MediaStream(streamRef.current.getTracks());
          setLocalStream(updated);
          if (onLocalStreamChange) {
            onLocalStreamChange(updated);
          }
          setIsMicMuted(false);
        }
      } catch (err) {
        alert('Mikrofon erişimine izin verilmedi.');
      }
    }
  };

  // Capture single snapshot frame from current video feed(s)
  const captureFrame = (): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const localVideo = localVideoRef.current;
  const remoteVideo = remoteVideoRef.current;

  if (mode === 'solo' || !isDuoConnected || !remoteVideo) {
    // Solo Mode: Single centered/mirrored shot
    if (localVideo) {
      ctx.save();
      // Mirror horizontally for natural front selfie view
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);

      // Draw cover
      const vRatio = localVideo.videoWidth / localVideo.videoHeight;
      const cRatio = canvas.width / canvas.height;
      let sWidth = localVideo.videoWidth;
      let sHeight = localVideo.videoHeight;
      let sx = 0;
      let sy = 0;

      if (vRatio > cRatio) {
        sWidth = localVideo.videoHeight * cRatio;
        sx = (localVideo.videoWidth - sWidth) / 2;
      } else {
        sHeight = localVideo.videoWidth / cRatio;
        sy = (localVideo.videoHeight - sHeight) / 2;
      }

      ctx.drawImage(localVideo, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (activeEffectRef.current !== 'none' && localLandmarksRef.current.length > 0) {
        if (is3DEffect(activeEffectRef.current)) {
          if (!ar3DRef.current) {
            ar3DRef.current = new AR3DRenderer();
          }
          const arCanvas = ar3DRef.current.render(
            activeEffectRef.current,
            localLandmarksRef.current[0],
            localMatricesRef.current[0] || null,
            localVideo.videoWidth,
            localVideo.videoHeight,
            canvas.width,
            canvas.height,
            true,
            performance.now()
          );
          if (arCanvas) {
            ctx.drawImage(arCanvas, 0, 0, canvas.width, canvas.height);
          }
        } else {
          drawFaceEffects(
            ctx,
            localLandmarksRef.current,
            activeEffectRef.current,
            localVideo.videoWidth,
            localVideo.videoHeight,
            0,
            0,
            canvas.width,
            canvas.height,
            true,
            performance.now()
          );
        }
      }

      // Draw hand heart on captured photo ONLY when the actual heart gesture is active
      if (activeEffectRef.current === 'hearteyes' && gestureActiveRef.current && lastHandsRef.current) {
        drawHandHeart(
          ctx,
          lastHandsRef.current,
          localVideo.videoWidth,
          localVideo.videoHeight,
          0,
          0,
          canvas.width,
          canvas.height,
          true,
          performance.now()
        );
      }
    }
  } else {
    // Duo Mode: Split side-by-side composite
    const halfWidth = canvas.width / 2;

    // 1. Draw Local User on Left Half
    if (localVideo) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, halfWidth, canvas.height);
      ctx.clip();

      ctx.translate(halfWidth, 0);
      ctx.scale(-1, 1);

      const vRatio = localVideo.videoWidth / localVideo.videoHeight;
      const targetRatio = halfWidth / canvas.height;
      let sWidth = localVideo.videoWidth;
      let sHeight = localVideo.videoHeight;
      let sx = 0;
      let sy = 0;

      if (vRatio > targetRatio) {
        sWidth = localVideo.videoHeight * targetRatio;
        sx = (localVideo.videoWidth - sWidth) / 2;
      } else {
        sHeight = localVideo.videoWidth / targetRatio;
        sy = (localVideo.videoHeight - sHeight) / 2;
      }

      ctx.drawImage(localVideo, sx, sy, sWidth, sHeight, 0, 0, halfWidth, canvas.height);
      ctx.restore();

      if (activeEffectRef.current !== 'none' && localLandmarksRef.current.length > 0) {
        if (is3DEffect(activeEffectRef.current)) {
          if (!ar3DRef.current) {
            ar3DRef.current = new AR3DRenderer();
          }
          const arCanvas = ar3DRef.current.render(
            activeEffectRef.current,
            localLandmarksRef.current[0],
            localMatricesRef.current[0] || null,
            localVideo.videoWidth,
            localVideo.videoHeight,
            halfWidth,
            canvas.height,
            true,
            performance.now()
          );
          if (arCanvas) {
            ctx.drawImage(arCanvas, 0, 0, halfWidth, canvas.height);
          }
        } else {
          drawFaceEffects(
            ctx,
            localLandmarksRef.current,
            activeEffectRef.current,
            localVideo.videoWidth,
            localVideo.videoHeight,
            0,
            0,
            halfWidth,
            canvas.height,
            true,
            performance.now()
          );
        }
      }
    }

    // 2. Draw Remote User on Right Half
    if (remoteVideo) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(halfWidth, 0, halfWidth, canvas.height);
      ctx.clip();

      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);

      const vRatio = remoteVideo.videoWidth / remoteVideo.videoHeight;
      const targetRatio = halfWidth / canvas.height;
      let sWidth = remoteVideo.videoWidth;
      let sHeight = remoteVideo.videoHeight;
      let sx = 0;
      let sy = 0;

      if (vRatio > targetRatio) {
        sWidth = remoteVideo.videoHeight * targetRatio;
        sx = (remoteVideo.videoWidth - sWidth) / 2;
      } else {
        sHeight = remoteVideo.videoWidth / targetRatio;
        sy = (remoteVideo.videoHeight - sHeight) / 2;
      }

      ctx.drawImage(remoteVideo, sx, sy, sWidth, sHeight, 0, 0, halfWidth, canvas.height);
      ctx.restore();
    }

    // 3. Clean subtle dividing line between the two persons
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(halfWidth, 0);
    ctx.lineTo(halfWidth, canvas.height);
    ctx.stroke();
  }

  return canvas.toDataURL('image/jpeg', 0.92);
};

// Helper that shows flash while capturing
const captureWithFlash = async (): Promise<string> => {
  const el = flashOverlayRef.current;
  if (isFlashEnabled && el) {
    // Show the white overlay instantly (no CSS transition delay)
    el.style.transition = 'none';
    el.style.opacity = '1';
    // Force a reflow so the browser commits the style change
    void el.offsetHeight;
    // Wait until the browser has actually painted the white frame
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    // Hold briefly so the light illuminates the subject / auto-exposure adapts
    await new Promise((r) => setTimeout(r, 150));
  }
  const data = captureFrame();
  if (isFlashEnabled && el) {
    // Keep the flash visible briefly, then fade it out
    await new Promise((r) => setTimeout(r, 100));
    el.style.transition = 'opacity 180ms ease-out';
    el.style.opacity = '0';
  }
  return data;
};

  // Run 4+4 (8-shot) or single-half retake sequence
  const startCaptureSequence = useCallback(
    async (target: 'all' | 'first' | 'second' = 'all') => {
      if (isCapturing) return;

      if (onTriggerCaptureBroadcast) {
        onTriggerCaptureBroadcast();
      }

      setIsCapturing(true);

      // Prepare 8-slot array preserving the untouched half when retaking one half
      const slots: string[] = Array.from({ length: 8 }, (_, idx) => capturedPhotos[idx] || '');
      if (target === 'all') {
        slots.fill('');
      } else if (target === 'first') {
        for (let i = 0; i < 4; i++) slots[i] = '';
      } else if (target === 'second') {
        for (let i = 4; i < 8; i++) slots[i] = '';
      }
      setCapturedPhotos([...slots]);

      const startIdx = target === 'second' ? 4 : 0;
      const endIdx = target === 'first' ? 3 : 7;
      setTotalTargetShots(target === 'all' ? 8 : 4);

      const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

      for (let i = startIdx; i <= endIdx; i++) {
        const shotNumber = i + 1;
        setCurrentShot(shotNumber);
        const halfLabel = shotNumber <= 4 ? '1. Yarı' : '2. Yarı';
        const prepStatus = `${halfLabel} • Poz ${shotNumber}/8 hazırlanıyor...`;
        setStatusMessage(prepStatus);

        // 3-2-1 Synchronized Countdown (Master broadcasts every tick to peer)
        for (let c = 3; c >= 1; c--) {
          setCountdown(c);
          playCountdownBeep(c === 1);
          if (isDuoConnected && onSendMessage) {
            onSendMessage({
              type: 'COUNTDOWN_TICK',
              count: c,
              shotIndex: shotNumber,
              status: prepStatus,
            });
          }
          await delay(850);
        }

        setCountdown(null);
        if (isDuoConnected && onSendMessage) {
          onSendMessage({ type: 'COUNTDOWN_TICK', count: null, shotIndex: shotNumber });
          onSendMessage({ type: 'FLASH_TRIGGER', shotIndex: shotNumber });
        }

        // Flash + Capture
        playShutterSound();
        const photoData = await captureWithFlash();
        slots[i] = photoData;
        setCapturedPhotos([...slots]);

        if (isDuoConnected && onSendMessage) {
          onSendMessage({ type: 'SHOT_TAKEN', photo: photoData, shotIndex: i });
        }

        // Pause between shots
        if (i < endIdx) {
          const pauseMsg =
            target === 'all' && i === 3
              ? '1. Yarı bitti! 2. Yarı başlıyor (5–8)...'
              : `Harika! Sıradaki poz (${shotNumber + 1}/8) için hazırlan...`;
          setStatusMessage(pauseMsg);
          if (isDuoConnected && onSendMessage) {
            onSendMessage({
              type: 'COUNTDOWN_TICK',
              count: null,
              shotIndex: shotNumber + 1,
              status: pauseMsg,
            });
          }
          await delay(target === 'all' && i === 3 ? 2400 : 1900);
        }
      }

      setStatusMessage('Tüm çekimler tamamlandı!');
      confetti({
        particleCount: 95,
        spread: 75,
        origin: { y: 0.6 },
      });

      await delay(700);
      setIsCapturing(false);
      onPhotosComplete(slots.filter(Boolean));
    },
    [
      isCapturing,
      isFlashEnabled,
      mode,
      isDuoConnected,
      capturedPhotos,
      onPhotosComplete,
      onTriggerCaptureBroadcast,
      onSendMessage,
    ]
  );

  // Slave-side synchronized listener: follows Master's exact countdown, flash & shot updates
  useEffect(() => {
    if (!incomingSyncMsg) return;
    const { msg } = incomingSyncMsg;

    if (msg.type === 'START_CAPTURE') {
      setIsCapturing(true);
      setStatusMessage('Arkadaşın çekimi başlattı...');
    } else if (msg.type === 'COUNTDOWN_TICK') {
      setIsCapturing(true);
      setCurrentShot(msg.shotIndex);
      setCountdown(msg.count);
      if (msg.status) setStatusMessage(msg.status);
      if (msg.count !== null) {
        playCountdownBeep(msg.count === 1);
      }
    } else if (msg.type === 'FLASH_TRIGGER') {
      setCountdown(null);
      playShutterSound();
      if (isFlashEnabled && flashOverlayRef.current) {
        flashOverlayRef.current.style.transition = 'none';
        flashOverlayRef.current.style.opacity = '1';
        setTimeout(() => {
          if (flashOverlayRef.current) {
            flashOverlayRef.current.style.transition = 'opacity 180ms ease-out';
            flashOverlayRef.current.style.opacity = '0';
          }
        }, 240);
      }
    } else if (msg.type === 'SHOT_TAKEN') {
      setCapturedPhotos((prev) => {
        const next = Array.from({ length: 8 }, (_, idx) => prev[idx] || '');
        if (msg.shotIndex >= 0 && msg.shotIndex < 8) {
          next[msg.shotIndex] = msg.photo;
        }
        return next;
      });
    }
  }, [incomingSyncMsg, isFlashEnabled]);

  // Swap outgoing WebRTC video track between raw camera and AR-composited canvas in Duo mode
  useEffect(() => {
    if (mode !== 'duo' || !isDuoConnected || !onReplaceVideoTrack) return;

    if (activeEffect !== 'none') {
      if (!webrtcCanvasRef.current) {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 480;
        webrtcCanvasRef.current = c;
      }
      if (!webrtcStreamRef.current) {
        webrtcStreamRef.current = webrtcCanvasRef.current.captureStream(30);
      }
      const arTrack = webrtcStreamRef.current.getVideoTracks()[0];
      if (arTrack) {
        onReplaceVideoTrack(arTrack);
      }
    } else {
      const rawTrack = streamRef.current?.getVideoTracks()[0] || null;
      if (rawTrack) {
        onReplaceVideoTrack(rawTrack);
      }
    }
  }, [mode, isDuoConnected, activeEffect, onReplaceVideoTrack]);

  // Real-time face tracking & AR overlay loop
  useEffect(() => {
    const overlay = localOverlayRef.current;
    if (activeEffect === 'none') {
      localLandmarksRef.current = [];
      if (overlay) {
        const ctx = overlay.getContext('2d');
        ctx?.clearRect(0, 0, overlay.width, overlay.height);
      }
      return;
    }

    if (!isFaceModelReady) return;

    let rafId = 0;

    const renderLoop = (timeMs: number) => {
      const video = localVideoRef.current;
      const canvas = localOverlayRef.current;

      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const targetH = Math.max(1, Math.round(canvas.clientHeight * dpr));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const detected = detectForVideo(video);
          if (detected !== null) {
            if (detected.faceLandmarks.length > 0) {
              localLandmarksRef.current = smoothLandmarks(
                localLandmarksRef.current.length > 0 ? localLandmarksRef.current : null,
                detected.faceLandmarks,
                0.5
              );
              localMatricesRef.current = detected.matrices;
            } else {
              localLandmarksRef.current = [];
              localMatricesRef.current = [];
            }
          }

          if (localLandmarksRef.current.length > 0) {
            if (is3DEffect(activeEffect)) {
              if (!ar3DRef.current) {
                ar3DRef.current = new AR3DRenderer();
              }
              const arCanvas = ar3DRef.current.render(
                activeEffect,
                localLandmarksRef.current[0],
                localMatricesRef.current[0] || null,
                video.videoWidth,
                video.videoHeight,
                canvas.width,
                canvas.height,
                true,
                timeMs
              );
              if (arCanvas) {
                ctx.drawImage(arCanvas, 0, 0, canvas.width, canvas.height);
              }
            } else {
              drawFaceEffects(
                ctx,
                localLandmarksRef.current,
                activeEffect,
                video.videoWidth,
                video.videoHeight,
                0,
                0,
                canvas.width,
                canvas.height,
                true,
                timeMs
              );
            }
          }

          // Hand-gesture heart for the love filter
          if (activeEffect === 'hearteyes') {
            let hands: any = null;
            try {
              hands = detectHandsForVideo(video);
            } catch (e) {
              console.error('hand detect error', e);
            }
            if (hands && hands.length > 0) {
              lastHandsRef.current = hands;
              missingHandsFramesRef.current = 0;
            } else {
              missingHandsFramesRef.current += 1;
              if (missingHandsFramesRef.current > 10) {
                lastHandsRef.current = null;
              }
            }

            let gestureOk = false;
            if (hands && hands.length >= 2 && hands[0].length >= 21 && hands[1].length >= 21) {
              // Strict Two-Hand Heart: both index tips close & above both thumb tips, which are also close
              const h0 = hands[0];
              const h1 = hands[1];
              const size0 = Math.hypot(h0[0].x - h0[9].x, h0[0].y - h0[9].y);
              const size1 = Math.hypot(h1[0].x - h1[9].x, h1[0].y - h1[9].y);
              const avgSize = Math.max(0.05, (size0 + size1) / 2);

              const indexTipsDist = Math.hypot(h0[8].x - h1[8].x, h0[8].y - h1[8].y);
              const thumbTipsDist = Math.hypot(h0[4].x - h1[4].x, h0[4].y - h1[4].y);
              const indexAboveThumbs = (h0[8].y + h1[8].y) / 2 < (h0[4].y + h1[4].y) / 2;

              gestureOk =
                indexTipsDist < avgSize * 0.6 &&
                thumbTipsDist < avgSize * 0.7 &&
                indexAboveThumbs;
            } else if (hands && hands.length === 1 && hands[0].length >= 21) {
              // One-Hand Korean Finger Heart (🫰): thumb & index crossed/pinched upright + other 3 fingers folded
              const h = hands[0];
              const handSize = Math.max(0.05, Math.hypot(h[0].x - h[9].x, h[0].y - h[9].y));
              const tipToTip = Math.hypot(h[4].x - h[8].x, h[4].y - h[8].y);
              const thumbIpToIndexPip = Math.hypot(h[3].x - h[6].x, h[3].y - h[6].y);
              const thumbTipToIndexPip = Math.hypot(h[4].x - h[6].x, h[4].y - h[6].y);
              const crossedOrPinched =
                Math.min(tipToTip, thumbIpToIndexPip, thumbTipToIndexPip) < handSize * 0.65;
              // Both thumb and index tips raised above knuckles (rejects C-shape / sideways claw)
              const bothRaised = h[4].y < h[5].y && h[8].y < h[5].y;
              const middleFolded = h[12].y > h[10].y;
              const ringFolded = h[16].y > h[14].y;
              const pinkyFolded = h[20].y > h[18].y;
              gestureOk =
                crossedOrPinched &&
                bothRaised &&
                middleFolded &&
                ringFolded &&
                pinkyFolded;
            }
            if (gestureOk) {
              gestureActiveRef.current = true;
              gestureMissRef.current = 0;
              if (hands && hands.length > 0) {
                lastHandsRef.current = hands;
              }
            } else {
              gestureMissRef.current += 1;
              if (gestureMissRef.current > 8) {
                gestureActiveRef.current = false;
                lastHandsRef.current = null;
              }
            }


            if (gestureActiveRef.current && lastHandsRef.current) {
              try {
                drawHandHeart(
                  ctx,
                  lastHandsRef.current,
                  video.videoWidth,
                  video.videoHeight,
                  0,
                  0,
                  canvas.width,
                  canvas.height,
                  true,
                  timeMs
                );
              } catch (e) {
                console.error('drawHandHeart error', e);
              }
            }
          }

          // Composite AR effect onto outgoing WebRTC canvas in Duo mode so peer sees your effect live!
          if (mode === 'duo' && isDuoConnected && webrtcCanvasRef.current) {
            const wc = webrtcCanvasRef.current;
            const wctx = wc.getContext('2d');
            if (wctx) {
              const vRatio = video.videoWidth / video.videoHeight;
              const cRatio = wc.width / wc.height;
              let sWidth = video.videoWidth;
              let sHeight = video.videoHeight;
              let sx = 0;
              let sy = 0;
              if (vRatio > cRatio) {
                sWidth = video.videoHeight * cRatio;
                sx = (video.videoWidth - sWidth) / 2;
              } else {
                sHeight = video.videoWidth / cRatio;
                sy = (video.videoHeight - sHeight) / 2;
              }

              // Draw unmirrored video + unmirrored AR effect (peer applies scaleX(-1) on remoteVideo)
              wctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, wc.width, wc.height);

              if (localLandmarksRef.current.length > 0) {
                if (is3DEffect(activeEffect)) {
                  if (!ar3DRef.current) {
                    ar3DRef.current = new AR3DRenderer();
                  }
                  const arCanvas = ar3DRef.current.render(
                    activeEffect,
                    localLandmarksRef.current[0],
                    localMatricesRef.current[0] || null,
                    video.videoWidth,
                    video.videoHeight,
                    wc.width,
                    wc.height,
                    false,
                    timeMs
                  );
                  if (arCanvas) {
                    wctx.drawImage(arCanvas, 0, 0, wc.width, wc.height);
                  }
                } else {
                  drawFaceEffects(
                    wctx,
                    localLandmarksRef.current,
                    activeEffect,
                    video.videoWidth,
                    video.videoHeight,
                    0,
                    0,
                    wc.width,
                    wc.height,
                    false,
                    timeMs
                  );
                }
              }

              if (activeEffect === 'hearteyes' && gestureActiveRef.current && lastHandsRef.current) {
                try {
                  drawHandHeart(
                    wctx,
                    lastHandsRef.current,
                    video.videoWidth,
                    video.videoHeight,
                    0,
                    0,
                    wc.width,
                    wc.height,
                    false,
                    timeMs
                  );
                } catch {
                  // ignore
                }
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [activeEffect, isFaceModelReady, detectForVideo, mode, isDuoConnected]);

  // Clean up Three.js WebGL context on unmount
  useEffect(() => {
    return () => {
      if (ar3DRef.current) {
        ar3DRef.current.dispose();
        ar3DRef.current = null;
      }
    };
  }, []);

  return (
    <div className="relative w-full max-w-5xl mx-auto px-4 py-4 flex flex-col items-center">
      {/* Blinding Screen Flash Overlay (for dark environment illumination) */}
      <div
        ref={flashOverlayRef}
        className="fixed inset-0 z-[100] bg-white pointer-events-none opacity-0 transition-opacity duration-200"
      />

      {/* Top Controls Bar */}
      <div className="w-full flex items-center justify-between gap-1.5 mb-3 bg-slate-900/90 backdrop-blur-md p-2 sm:px-4 sm:py-3 rounded-2xl border border-slate-800 shadow-lg">
        {/* Mode Switcher: Solo vs Duo */}
        <div className="flex items-center gap-1.5">
          <div className="flex bg-slate-950 p-0.5 sm:p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => onModeChange('solo')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition ${
                mode === 'solo'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User size={13} />
              <span>Solo</span>
            </button>
            <button
              onClick={() => {
                onModeChange('duo');
                if (!isDuoConnected) onOpenDuoModal();
              }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition ${
                mode === 'duo'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users size={13} />
              <span>2 Kişi</span>
              {isDuoConnected && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              )}
            </button>
          </div>

          {mode === 'duo' && (
            <button
              onClick={onOpenDuoModal}
              className={`text-[11px] px-2.5 py-1.5 rounded-xl border font-medium flex items-center gap-1 transition ${
                isDuoConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300 animate-pulse'
              }`}
            >
              <Users size={12} />
              <span>{isDuoConnected ? 'Bağlı' : 'Davet'}</span>
            </button>
          )}
        </div>

        {/* Camera and Flash Utility Toggles */}
        <div className="flex items-center gap-1 sm:gap-2">
          {/* Flash Toggle */}
          <button
            onClick={() => setIsFlashEnabled(!isFlashEnabled)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              isFlashEnabled
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Karanlık ortam flaşı (ekran parlatma)"
          >
            {isFlashEnabled ? <Zap size={14} /> : <ZapOff size={14} />}
            <span className="text-[11px] hidden sm:inline">Flaş</span>
          </button>

          {/* Mic Toggle (Duo Mode) */}
          {mode === 'duo' && (
            <button
              onClick={toggleMic}
              className={`p-1.5 sm:p-2 rounded-xl text-xs font-semibold border transition ${
                isMicMuted
                  ? 'bg-red-500/20 border-red-500/40 text-red-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
              title={isMicMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
            >
              {isMicMuted ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Remote Audio Element for Clear Voice Transmission */}
      <audio ref={remoteAudioRef} autoPlay playsInline controls={false} className="hidden" />

      {/* Main Viewfinder Screen */}
      <div
        onClick={() => {
          if (localVideoRef.current && localVideoRef.current.paused) {
            localVideoRef.current.play().catch(console.warn);
          }
          if (remoteAudioRef.current && remoteAudioRef.current.paused) {
            remoteAudioRef.current.play().catch(console.warn);
          }
        }}
        className="relative w-full aspect-[4/3] md:aspect-[16/10] bg-slate-950 rounded-3xl overflow-hidden border-2 border-slate-800 shadow-2xl flex items-center justify-center cursor-pointer"
      >
        {hasCameraPermission === false ? (
          <div className="text-center p-6 space-y-3 max-w-md">
            <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <Camera size={32} />
            </div>
            <p className="text-base font-bold text-white">
              Kamera Başlatılamadı
            </p>
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl leading-relaxed">
              {errorMessage || 'Fotoğraf çekebilmek için tarayıcınızdan kamera iznini onaylayınız.'}
            </p>
            <button
              onClick={() => startCamera()}
              className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-rose-600/30"
            >
              Kamerayı Tekrar Başlat
            </button>
          </div>
        ) : mode === 'solo' || !isDuoConnected ? (
          /* Solo Viewfinder */
          <div className="relative w-full h-full flex items-center justify-center">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{
                transform: 'scaleX(-1)',
              }}
              className="w-full h-full object-cover"
            />
            <canvas
              ref={localOverlayRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            />
            {/* Solo Aesthetic Corner Viewfinder brackets */}
            <div className="absolute inset-6 pointer-events-none border border-white/20 rounded-2xl">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-rose-400" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-rose-400" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-rose-400" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-rose-400" />
            </div>

            {mode === 'duo' && !isDuoConnected && (
              <div className="absolute top-4 left-4 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <Users size={14} />
                <span>Arkadaşın bekleniyor...</span>
                <button
                  onClick={onOpenDuoModal}
                  className="underline hover:text-white font-semibold ml-1"
                >
                  Davet Et
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Duo Split-Screen Viewfinder */
          <div className="relative w-full h-full grid grid-cols-2">
            {/* Local User (Left) */}
            <div className="relative w-full h-full overflow-hidden border-r border-rose-500/30">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  transform: 'scaleX(-1)',
                }}
                className="w-full h-full object-cover"
              />
              <canvas
                ref={localOverlayRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
              />
              <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-300 border border-white/10">
                Sen
              </div>
            </div>

            {/* Remote User (Right) */}
            <div className="relative w-full h-full overflow-hidden">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                style={{
                  transform: 'scaleX(-1)',
                }}
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg text-[11px] font-semibold text-pink-300 border border-white/10">
                Arkadaşın
              </div>
            </div>
          </div>
        )}

        {/* Countdown Overlay Display */}
        {countdown !== null && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
            <div className="relative flex items-center justify-center">
              <span className="w-28 h-28 sm:w-36 sm:h-36 rounded-full border-4 border-rose-500/40 animate-pulse-ring absolute" />
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-rose-600/95 text-white font-extrabold text-5xl sm:text-6xl flex items-center justify-center shadow-2xl border-2 border-white/60 animate-bounce">
                {countdown}
              </div>
            </div>
          </div>
        )}

        {/* Current Shot Badge (e.g. 1/8) */}
        {isCapturing && (
          <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 bg-rose-600/90 backdrop-blur-md text-white font-bold text-xs px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full shadow-lg border border-white/30 flex items-center gap-1.5 animate-pulse">
            <Camera size={13} />
            <span>Kare {currentShot} / {totalTargetShots === 8 ? 8 : 8}</span>
          </div>
        )}

        {/* Status Cue bar */}
        {isCapturing && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 bg-black/75 backdrop-blur-md px-3.5 py-1 rounded-full text-xs font-semibold text-rose-300 border border-white/10 shadow-lg whitespace-nowrap">
            {statusMessage}
          </div>
        )}

        {/* Face Tracking Model Loading / Error Indicator */}
        {activeEffect !== 'none' && (isModelLoading || modelError || isHandModelLoading || handModelError) && (
          <div className="absolute top-3 left-3 z-20 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-full text-[11px] font-semibold border border-white/15 shadow-lg flex items-center gap-1.5">
            {modelError || handModelError ? (
              <span className="text-rose-300">{modelError || handModelError}</span>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping" />
                <span className="text-slate-200">Yüz takibi hazırlanıyor...</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Snapchat-style Face-Tracking AR Effects Bar */}
      <div className="w-full mt-3.5 bg-slate-900/70 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-2 shadow-lg">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-1">
          {FACE_EFFECTS.map((effect) => {
            const isSelected = activeEffect === effect.id;
            return (
              <button
                key={effect.id}
                type="button"
                disabled={isCapturing}
                onClick={() => setActiveEffect(effect.id)}
                className={`shrink-0 flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl transition-all ${
                  isSelected
                    ? 'bg-gradient-to-b from-rose-500/25 to-pink-500/15 ring-2 ring-rose-500 text-white scale-[1.04] shadow-md shadow-rose-500/20'
                    : 'bg-slate-950/70 hover:bg-slate-800/80 text-slate-300 border border-white/[0.06]'
                } disabled:opacity-50`}
              >
                <span className="w-9 h-9 rounded-full bg-slate-900/90 flex items-center justify-center text-lg shadow-inner border border-white/10">
                  {effect.emoji}
                </span>
                <span className="text-[11px] font-semibold leading-none">{effect.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4+4 Photo Slots & Capture / Half-Retake Controls */}
      <div className="w-full mt-3.5 bg-slate-900/70 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-3 sm:p-4 shadow-xl space-y-3.5">
        {/* Two 4-shot halves */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { label: '1. Yarı (1–4)', start: 0, key: 'first' as const },
            { label: '2. Yarı (5–8)', start: 4, key: 'second' as const },
          ].map((half) => {
            const isHighlighted = retakeHalf === half.key;
            return (
              <div
                key={half.key}
                className={`p-2.5 rounded-xl border transition ${
                  isHighlighted
                    ? 'bg-rose-500/10 border-rose-500/50 ring-1 ring-rose-500/30'
                    : 'bg-slate-950/60 border-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {half.label}
                  </span>
                  {capturedPhotos.some(Boolean) && !isCapturing && (
                    <button
                      type="button"
                      onClick={() => startCaptureSequence(half.key)}
                      className="text-[11px] font-semibold text-rose-300 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/25 transition"
                    >
                      <RotateCcw size={11} />
                      <span>Tekrar Çek</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((offset) => {
                    const idx = half.start + offset;
                    const photo = capturedPhotos[idx];
                    return (
                      <div
                        key={idx}
                        className={`relative aspect-square rounded-lg border overflow-hidden flex items-center justify-center transition-all ${
                          photo
                            ? 'border-rose-500/70 ring-1 ring-rose-500/30'
                            : currentShot === idx + 1 && isCapturing
                            ? 'border-rose-400 bg-rose-500/15 animate-pulse'
                            : 'border-slate-800 bg-slate-900/70'
                        }`}
                      >
                        {photo ? (
                          <img src={photo} alt={`Kare ${idx + 1}`} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold text-slate-500">{idx + 1}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {retakeHalf === 'first' || retakeHalf === 'second' ? (
            <>
              <button
                disabled={isCapturing || hasCameraPermission === false}
                onClick={() => startCaptureSequence(retakeHalf)}
                className={`w-full sm:flex-1 flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base transition-all shadow-xl ${
                  isCapturing
                    ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 hover:from-rose-400 hover:to-fuchsia-500 text-white shadow-rose-500/30 hover:scale-[1.01] active:scale-95'
                }`}
              >
                <Camera size={19} className={isCapturing ? 'animate-spin' : ''} />
                <span>
                  {isCapturing
                    ? `Çekiliyor (${currentShot}/8)...`
                    : retakeHalf === 'first'
                    ? '1. Yarıyı Tekrar Çek (1–4)'
                    : '2. Yarıyı Tekrar Çek (5–8)'}
                </span>
                <Sparkles size={16} className="text-amber-300 animate-pulse" />
              </button>
              <button
                disabled={isCapturing || hasCameraPermission === false}
                onClick={() => startCaptureSequence('all')}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl font-bold text-xs sm:text-sm bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition disabled:opacity-50"
              >
                <RotateCcw size={15} />
                <span>8 Kareyi Sıfırdan Çek</span>
              </button>
            </>
          ) : (
            <button
              disabled={isCapturing || hasCameraPermission === false}
              onClick={() => startCaptureSequence('all')}
              className={`w-full sm:w-auto sm:min-w-[300px] flex items-center justify-center gap-2.5 px-7 py-3.5 sm:py-4 rounded-2xl font-extrabold text-sm sm:text-base transition-all shadow-xl ${
                isCapturing
                  ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 hover:from-rose-400 hover:to-fuchsia-500 text-white shadow-rose-500/30 hover:scale-[1.02] active:scale-95'
              }`}
            >
              <Camera size={19} className={isCapturing ? 'animate-spin' : ''} />
              <span>
                {isCapturing ? `Çekiliyor (${currentShot}/8)...` : '8 Kare Çekimi Başlat (4+4)'}
              </span>
              <Sparkles size={16} className="text-amber-300 animate-pulse" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
