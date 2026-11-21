import { useState, useEffect } from 'react';
import { Camera, Users, Heart, Film } from 'lucide-react';
import { CameraView } from './components/CameraView';
import { PhotoStripCustomizer } from './components/PhotoStripCustomizer';
import { DuoRoomModal } from './components/DuoRoomModal';
import { useWebRTC } from './hooks/useWebRTC';
import type { PhotoboothMode, WebRTCMessage } from './types/photobooth';

export function App() {
  const [screen, setScreen] = useState<'camera' | 'customizer'>('camera');
  const [mode, setMode] = useState<PhotoboothMode>('solo');
  const [isDuoModalOpen, setIsDuoModalOpen] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [externalCaptureTrigger, setExternalCaptureTrigger] = useState<number>(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  // WebRTC hook
  const {
    peerId,
    remotePeerId,
    isConnected,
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
        // Trigger synchronized capture sequence
        setExternalCaptureTrigger(Date.now());
      } else if (msg.type === 'PHOTOS_SYNC') {
        // Peer captured the photos and broadcasted them
        setPhotos(msg.photos);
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
        // Delay slightly for peer init
        setTimeout(() => {
          joinRoom(roomParam);
        }, 800);
      }
    }
  }, [initPeer, joinRoom]);

  // When user clicks "Oda Oluştur"
  const handleCreateRoom = () => {
    initPeer();
  };

  // When user joins a room code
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

  // Broadcast capture start to remote peer
  const handleTriggerCaptureBroadcast = () => {
    if (isConnected) {
      sendMessage({ type: 'START_CAPTURE' });
    }
  };

  // When all 4 photos are captured
  const handlePhotosComplete = (newPhotos: string[]) => {
    setPhotos(newPhotos);
    setScreen('customizer');

    // Broadcast photos to peer if in duo mode
    if (isConnected) {
      sendMessage({ type: 'PHOTOS_SYNC', photos: newPhotos });
    }
  };

  // Reset to retake photos
  const handleRetake = () => {
    setPhotos([]);
    setScreen('camera');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#080b11] text-slate-100 selection:bg-rose-500 selection:text-white">
      {/* Top Header Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-rose-500 via-pink-500 to-rose-600 flex items-center justify-center text-white shadow-md shadow-rose-500/30">
              <Film size={18} />
            </div>
            <div>
              <span className="font-extrabold text-base sm:text-lg tracking-tight text-white flex items-center gap-1.5 font-['Outfit']">
                SnapTogether
                <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-semibold border border-rose-500/30 hidden xs:inline">
                  Photobooth
                </span>
              </span>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {screen === 'customizer' ? (
              <button
                onClick={handleRetake}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition border border-slate-700"
              >
                <Camera size={13} />
                <span>Yeni Çekim</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setMode('duo');
                  setIsDuoModalOpen(true);
                  if (!peerId) handleCreateRoom();
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-xl text-xs font-semibold border transition ${
                  isConnected
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-600/15 border-rose-500/30 text-rose-300 hover:bg-rose-600/25'
                }`}
              >
                <Users size={13} />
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
            remoteStream={remoteStream}
            onPhotosComplete={handlePhotosComplete}
            onTriggerCaptureBroadcast={handleTriggerCaptureBroadcast}
            externalCaptureTrigger={externalCaptureTrigger}
            onLocalStreamChange={setLocalStream}
          />
        ) : (
          <PhotoStripCustomizer photos={photos} onRetake={handleRetake} />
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

      {/* Footer */}
      <footer className="border-t border-slate-900 py-4 px-4 text-center text-xs text-slate-500">
        <p className="flex items-center justify-center gap-1.5">
          <span>Online Photobooth • Vercel Ready</span>
          <span>•</span>
          <span className="flex items-center gap-1">
            Made with <Heart size={12} className="text-rose-500 fill-rose-500" /> for couples & besties
          </span>
        </p>
      </footer>
    </div>
  );
}

export default App;
