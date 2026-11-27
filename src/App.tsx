import { useState, useEffect } from 'react';
import { Camera, Users, Film } from 'lucide-react';
import { CameraView } from './components/CameraView';
import { PhotoStripCustomizer } from './components/PhotoStripCustomizer';
import { DuoRoomModal } from './components/DuoRoomModal';
import { useWebRTC } from './hooks/useWebRTC';
import type { PhotoboothMode, WebRTCMessage } from './types/photobooth';

export type RetakeHalf = 'all' | 'first' | 'second' | null;

export function App() {
  const [screen, setScreen] = useState<'camera' | 'customizer'>('camera');
  const [mode, setMode] = useState<PhotoboothMode>('solo');
  const [isDuoModalOpen, setIsDuoModalOpen] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [retakeHalf, setRetakeHalf] = useState<RetakeHalf>(null);
  const [externalCaptureTrigger, setExternalCaptureTrigger] = useState<number>(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [incomingShot, setIncomingShot] = useState<{ photo: string; shotIndex: number } | null>(null);

  // WebRTC hook
  const {
    peerId,
    remotePeerId,
    isConnected,
    isHost,
    remoteStream,
    statusText,
    initPeer,
    joinRoom,
    sendMessage,
    onMessage,
  } = useWebRTC(localStream);

  // Handle incoming WebRTC messages from peer
  useEffect(() => {
    onMessage((msg: WebRTCMessage) => {
      if (msg.type === 'START_CAPTURE') {
        setExternalCaptureTrigger(Date.now());
      } else if (msg.type === 'SHOT_TAKEN') {
        setIncomingShot({ photo: msg.photo, shotIndex: msg.shotIndex });
      } else if (msg.type === 'PHOTOS_SYNC') {
        setPhotos(msg.photos);
        setRetakeHalf(null);
        setScreen('customizer');
      }
    });
  }, [onMessage]);

  // Check URL parameters for ?room=ROOM_ID (auto-join)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const roomParam = urlParams.get('room');
      if (roomParam) {
        setMode('duo');
        setIsDuoModalOpen(true);
        initPeer();
        setTimeout(() => {
          joinRoom(roomParam);
        }, 800);
      }
    }
  }, [initPeer, joinRoom]);

  const handleCreateRoom = () => {
    initPeer();
  };

  const handleJoinRoom = (roomId: string) => {
    if (!peerId) {
      initPeer();
      setTimeout(() => {
        joinRoom(roomId);
      }, 700);
    } else {
      joinRoom(roomId);
    }
  };

  const handleTriggerCaptureBroadcast = () => {
    if (isConnected) {
      sendMessage({ type: 'START_CAPTURE' });
    }
  };

  // When 8 photos (or a retaken half) are completed
  const handlePhotosComplete = (newPhotos: string[]) => {
    setPhotos(newPhotos);
    setRetakeHalf(null);
    setScreen('customizer');

    if (isConnected) {
      sendMessage({ type: 'PHOTOS_SYNC', photos: newPhotos });
    }
  };

  const handleRetakeAll = () => {
    setPhotos([]);
    setRetakeHalf('all');
    setScreen('camera');
  };

  const handleRetakeFirstHalf = () => {
    setRetakeHalf('first');
    setScreen('camera');
  };

  const handleRetakeSecondHalf = () => {
    setRetakeHalf('second');
    setScreen('camera');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090f] text-slate-100 selection:bg-rose-500 selection:text-white relative overflow-x-hidden">
      {/* Subtle Ambient Studio Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-40 left-1/4 w-[480px] h-[480px] rounded-full bg-rose-600/10 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[420px] rounded-full bg-fuchsia-600/10 blur-[130px]" />
      </div>

      {/* Top Header Navbar */}
      <header className="border-b border-white/[0.06] bg-slate-950/75 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-rose-500 via-pink-500 to-fuchsia-500 flex items-center justify-center text-white shadow-lg shadow-rose-500/25 ring-1 ring-white/20">
              <Film size={18} />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-base sm:text-lg tracking-tight text-white flex items-center gap-2 font-['Outfit'] leading-none">
                SnapTogether
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-semibold border border-rose-500/25 hidden sm:inline">
                  4+4 Studio
                </span>
              </span>
              <span className="text-[10px] text-slate-400 hidden sm:block mt-0.5">
                Online Photobooth & AR Kamera
              </span>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {screen === 'customizer' ? (
              <button
                onClick={handleRetakeAll}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-200 transition border border-white/10"
              >
                <Camera size={14} />
                <span>Yeni Çekim</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setMode('duo');
                  setIsDuoModalOpen(true);
                  if (!peerId) handleCreateRoom();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-semibold border transition ${
                  isConnected
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 shadow-sm shadow-emerald-500/10'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-200 hover:bg-rose-500/25'
                }`}
              >
                <Users size={14} />
                <span>{isConnected ? '2 Kişi Bağlı' : 'Arkadaşını Çağır'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col justify-center">
        {screen === 'camera' ? (
          <CameraView
            mode={mode}
            onModeChange={(newMode) => setMode(newMode)}
            onOpenDuoModal={() => {
              setIsDuoModalOpen(true);
              if (!peerId) handleCreateRoom();
            }}
            isDuoConnected={isConnected}
            isHost={isHost}
            remoteStream={remoteStream}
            existingPhotos={photos}
            retakeHalf={retakeHalf}
            onPhotosComplete={handlePhotosComplete}
            onTriggerCaptureBroadcast={handleTriggerCaptureBroadcast}
            externalCaptureTrigger={externalCaptureTrigger}
            onLocalStreamChange={setLocalStream}
            onSendMessage={sendMessage}
            incomingShot={incomingShot}
          />
        ) : (
          <PhotoStripCustomizer
            photos={photos}
            onRetake={handleRetakeAll}
            onRetakeFirstHalf={handleRetakeFirstHalf}
            onRetakeSecondHalf={handleRetakeSecondHalf}
          />
        )}
      </main>

      {/* Duo Room Connection Modal */}
      <DuoRoomModal
        isOpen={isDuoModalOpen}
        onClose={() => setIsDuoModalOpen(false)}
        peerId={peerId}
        remotePeerId={remotePeerId}
        isConnected={isConnected}
        statusText={statusText}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
      />
    </div>
  );
}

export default App;
