import { useRef, useEffect, useState, useCallback } from 'react';
import {
  Camera,
  Zap,
  ZapOff,
  Users,
  User,
  FlipHorizontal,
  Mic,
  MicOff,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { playCountdownBeep, playShutterSound } from '../utils/soundEffects';
import type { PhotoboothMode } from '../types/photobooth';

interface CameraViewProps {
  mode: PhotoboothMode;
  onModeChange: (mode: PhotoboothMode) => void;
  onOpenDuoModal: () => void;
  isDuoConnected: boolean;
  remoteStream: MediaStream | null;
  onPhotosComplete: (photos: string[]) => void;
  onTriggerCaptureBroadcast?: () => void;
  externalCaptureTrigger?: number; // timestamp trigger from peer
}

export const CameraView: React.FC<CameraViewProps> = ({
  mode,
  onModeChange,
  onOpenDuoModal,
  isDuoConnected,
  remoteStream,
  onPhotosComplete,
  onTriggerCaptureBroadcast,
  externalCaptureTrigger,
}) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isFlashEnabled, setIsFlashEnabled] = useState<boolean>(true);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);

  // Capture sequence state
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [currentShot, setCurrentShot] = useState<number>(0); // 1 to 4
  const [countdown, setCountdown] = useState<number | null>(null);
  const [capturedPhotos, setCapturedPhotos] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('Hazır');

  // Start Camera
  const startCamera = useCallback(async (facing: 'user' | 'environment') => {
    try {
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: facing,
        },
        audio: true,
      });

      setLocalStream(stream);
      setHasCameraPermission(true);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error('Kamera erişim hatası:', err);
      setHasCameraPermission(false);
    }
  }, [localStream]);

  // Initial camera startup
  useEffect(() => {
    startCamera(cameraFacing);
    return () => {
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Sync remote video stream
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Flip camera (selfie / back)
  const toggleCameraFacing = () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    startCamera(nextFacing);
  };

  // Toggle microphone
  const toggleMic = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMicMuted(!audioTrack.enabled);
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
        if (cameraFacing === 'user') {
          // Mirror horizontally for natural selfie view
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
        }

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

      // 3. Subtle aesthetic dividing line between the two persons
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(halfWidth, 0);
      ctx.lineTo(halfWidth, canvas.height);
      ctx.stroke();

      // Mini duo heart badge in the middle
      ctx.fillStyle = '#f43f5e';
      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('❤️', halfWidth, canvas.height / 2);
    }

    return canvas.toDataURL('image/jpeg', 0.92);
  };

  // Run the 4 consecutive shots sequence
  const start4ShotSequence = useCallback(async () => {
    if (isCapturing) return;

    if (onTriggerCaptureBroadcast) {
      onTriggerCaptureBroadcast();
    }

    setIsCapturing(true);
    setCapturedPhotos([]);
    const photos: string[] = [];

    // Helper sleep
    const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

    for (let shotIndex = 1; shotIndex <= 4; shotIndex++) {
      setCurrentShot(shotIndex);
      setStatusMessage(`Poz ${shotIndex}/4 hazırlanıyor...`);

      // 3-2-1 Countdown
      for (let c = 3; c >= 1; c--) {
        setCountdown(c);
        playCountdownBeep(c === 1);
        await delay(900);
      }

      setCountdown(null);

      // Flash illumination (if flash enabled)
      if (isFlashEnabled) {
        setIsFlashing(true);
        // Wait 150ms for screen brightness to peak and illuminate subject
        await delay(150);
      }

      // Shutter sound & capture
      playShutterSound();
      const photoData = captureFrame();
      photos.push(photoData);
      setCapturedPhotos([...photos]);

      if (isFlashEnabled) {
        // Flash fadeout
        await delay(150);
        setIsFlashing(false);
      }

      // Pause between shots (except after the 4th shot)
      if (shotIndex < 4) {
        setStatusMessage(`Harika! Sıradaki poz (${shotIndex + 1}/4) için hazırlan...`);
        await delay(2200);
      }
    }

    // Sequence completed!
    setStatusMessage('Tüm çekimler tamamlandı!');
    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.6 },
    });

    await delay(800);
    setIsCapturing(false);
    onPhotosComplete(photos);
  }, [isCapturing, isFlashEnabled, mode, isDuoConnected, onPhotosComplete, onTriggerCaptureBroadcast]);

  // Listen to external capture trigger from remote peer
  useEffect(() => {
    if (externalCaptureTrigger && !isCapturing) {
      start4ShotSequence();
    }
  }, [externalCaptureTrigger]);

  return (
    <div className="relative w-full max-w-5xl mx-auto px-4 py-4 flex flex-col items-center">
      {/* Blinding Screen Flash Overlay (for dark environment illumination) */}
      {isFlashing && (
        <div className="fixed inset-0 z-[100] bg-white pointer-events-none transition-opacity duration-100" />
      )}

      {/* Top Controls Bar */}
      <div className="w-full flex items-center justify-between mb-4 bg-slate-900/80 backdrop-blur-md px-5 py-3 rounded-2xl border border-slate-800 shadow-lg">
        {/* Mode Switcher: Solo vs Duo */}
        <div className="flex items-center gap-2">
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => onModeChange('solo')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'solo'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User size={14} />
              Solo
            </button>
            <button
              onClick={() => {
                onModeChange('duo');
                if (!isDuoConnected) onOpenDuoModal();
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'duo'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users size={14} />
              2 Kişi Online
              {isDuoConnected && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              )}
            </button>
          </div>

          {mode === 'duo' && (
            <button
              onClick={onOpenDuoModal}
              className={`text-xs px-3 py-1.5 rounded-xl border font-medium flex items-center gap-1.5 transition ${
                isDuoConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300 animate-pulse'
              }`}
            >
              <Users size={14} />
              {isDuoConnected ? 'Oda Bağlı' : 'Odaya Davet Et'}
            </button>
          )}
        </div>

        {/* Camera and Flash Utility Toggles */}
        <div className="flex items-center gap-2">
          {/* Flash Toggle */}
          <button
            onClick={() => setIsFlashEnabled(!isFlashEnabled)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              isFlashEnabled
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Karanlık ortam flaşı (ekran parlatma)"
          >
            {isFlashEnabled ? <Zap size={15} /> : <ZapOff size={15} />}
            <span>Flaş {isFlashEnabled ? 'Açık' : 'Kapalı'}</span>
          </button>

          {/* Mic Toggle (Duo Mode) */}
          {mode === 'duo' && (
            <button
              onClick={toggleMic}
              className={`p-2 rounded-xl text-xs font-semibold border transition ${
                isMicMuted
                  ? 'bg-red-500/20 border-red-500/40 text-red-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
              title={isMicMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
            >
              {isMicMuted ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}

          {/* Flip Camera */}
          <button
            onClick={toggleCameraFacing}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition"
            title="Kamerayı Çevir"
          >
            <FlipHorizontal size={16} />
          </button>
        </div>
      </div>

      {/* Main Viewfinder Screen */}
      <div className="relative w-full aspect-[4/3] md:aspect-[16/10] bg-slate-950 rounded-3xl overflow-hidden border-2 border-slate-800 shadow-2xl flex items-center justify-center">
        {hasCameraPermission === false ? (
          <div className="text-center p-6 space-y-3">
            <Camera size={48} className="mx-auto text-slate-600" />
            <p className="text-base font-semibold text-slate-300">
              Kamera erişimine izin verilmedi.
            </p>
            <p className="text-xs text-slate-500 max-w-sm">
              Fotoğraf çekebilmek için tarayıcınızın adres çubuğundan kamera iznini onaylayınız.
            </p>
            <button
              onClick={() => startCamera(cameraFacing)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold transition"
            >
              Tekrar Dene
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
              className={`w-full h-full object-cover ${
                cameraFacing === 'user' ? 'scale-x-[-1]' : ''
              }`}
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
                className="w-full h-full object-cover scale-x-[-1]"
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
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg text-[11px] font-semibold text-pink-300 border border-white/10">
                Arkadaşın
              </div>
            </div>

            {/* Center Heart / Connection Badge */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-rose-600/90 text-white flex items-center justify-center text-sm shadow-lg border-2 border-white/40 pointer-events-none">
              ❤️
            </div>
          </div>
        )}

        {/* Countdown Overlay Display */}
        {countdown !== null && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
            <div className="relative flex items-center justify-center">
              <span className="w-36 h-36 rounded-full border-4 border-rose-500/40 animate-pulse-ring absolute" />
              <div className="w-28 h-28 rounded-full bg-rose-600/90 text-white font-extrabold text-6xl flex items-center justify-center shadow-2xl border-2 border-white/60 animate-bounce">
                {countdown}
              </div>
            </div>
          </div>
        )}

        {/* Current Shot Badge (e.g. 1/4) */}
        {isCapturing && (
          <div className="absolute top-4 right-4 z-20 bg-rose-600/90 backdrop-blur-md text-white font-bold text-xs px-3.5 py-1.5 rounded-full shadow-lg border border-white/30 flex items-center gap-1.5 animate-pulse">
            <Camera size={14} />
            <span>Kare {currentShot} / 4</span>
          </div>
        )}

        {/* Status Cue bar */}
        {isCapturing && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-black/70 backdrop-blur-md px-4 py-1.5 rounded-full text-xs font-semibold text-rose-300 border border-white/10 shadow-lg">
            {statusMessage}
          </div>
        )}
      </div>

      {/* Captured 4 Mini Thumbnails Bar */}
      <div className="w-full flex items-center justify-between gap-4 mt-6">
        {/* 4 Photo Progress Slots */}
        <div className="flex items-center gap-2.5">
          {[0, 1, 2, 3].map((idx) => {
            const photo = capturedPhotos[idx];
            return (
              <div
                key={idx}
                className={`relative w-14 h-14 md:w-16 md:h-16 rounded-xl border overflow-hidden flex items-center justify-center transition-all ${
                  photo
                    ? 'border-rose-500 ring-2 ring-rose-500/30'
                    : currentShot === idx + 1 && isCapturing
                    ? 'border-rose-400 bg-rose-500/10 animate-pulse'
                    : 'border-slate-800 bg-slate-900/60'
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

        {/* Large Shutter Button */}
        <div>
          <button
            disabled={isCapturing || hasCameraPermission === false}
            onClick={start4ShotSequence}
            className={`group relative flex items-center gap-3 px-8 py-4 rounded-2xl font-extrabold text-base transition-all shadow-xl ${
              isCapturing
                ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 hover:from-rose-400 hover:to-pink-500 text-white shadow-rose-500/30 hover:scale-105 active:scale-95'
            }`}
          >
            <Camera size={22} className={isCapturing ? 'animate-spin' : 'group-hover:rotate-12 transition-transform'} />
            <span>{isCapturing ? `Çekiliyor (${currentShot}/4)...` : '4 Kare Çekimi Başlat'}</span>
            <Sparkles size={18} className="text-amber-300 animate-pulse" />
          </button>
        </div>
      </div>
    </div>
  );
};
