import { useState, useEffect } from 'react';
import { Users, Copy, Check, Link2, X, PhoneCall, Sparkles, QrCode } from 'lucide-react';
import QRCode from 'qrcode';

interface DuoRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  peerId: string;
  remotePeerId: string;
  isConnected: boolean;
  statusText: string;
  onCreateRoom: () => void;
  onJoinRoom: (roomId: string) => void;
}

export const DuoRoomModal: React.FC<DuoRoomModalProps> = ({
  isOpen,
  onClose,
  peerId,
  remotePeerId,
  isConnected,
  statusText,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [inputRoomId, setInputRoomId] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');

  const roomLink = typeof window !== 'undefined' && peerId ? `${window.location.origin}?room=${peerId}` : '';

  useEffect(() => {
    if (roomLink) {
      QRCode.toDataURL(roomLink, {
        width: 300,
        margin: 1.5,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
        .then((url) => setQrCodeUrl(url))
        .catch((err) => console.error('QR code generation failed:', err));
    }
  }, [roomLink]);

  if (!isOpen) return null;

  const handleCopyLink = () => {
    if (!roomLink) return;
    navigator.clipboard.writeText(roomLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyCode = () => {
    if (!peerId) return;
    navigator.clipboard.writeText(peerId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl text-slate-100 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full bg-slate-800/60 hover:bg-slate-800 transition"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-2xl">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              2 Kişilik Online Kabin
              <Sparkles size={18} className="text-amber-400 animate-pulse" />
            </h2>
            <p className="text-xs text-slate-400">
              Arkadaşınla uzaktan aynı karede 4 fotoğraf çekilin!
            </p>
          </div>
        </div>

        {/* Connection Status Badge */}
        <div className="mb-6 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-3 h-3 rounded-full ${
                isConnected ? 'bg-emerald-500 animate-ping' : 'bg-amber-500 animate-pulse'
              }`}
            />
            <span className="text-sm font-medium text-slate-300">{statusText}</span>
          </div>
          {isConnected && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
              Bağlı
            </span>
          )}
        </div>

        {/* Already Connected View */}
        {isConnected ? (
          <div className="text-center py-4 space-y-4">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
              <PhoneCall size={32} />
            </div>
            <div>
              <p className="text-base font-semibold text-white">
                Arkadaşınız ile bağlantı kuruldu!
              </p>
              {remotePeerId && (
                <p className="text-[11px] font-mono text-emerald-400 mt-0.5">
                  ID: {remotePeerId}
                </p>
              )}
              <p className="text-xs text-slate-400 mt-1">
                Kamera ekranında ikiniz de yer alıyorsunuz. Hazır olduğunuzda çekimi başlatabilirsiniz.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full py-3 px-4 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 text-white transition shadow-lg shadow-rose-600/30"
            >
              Kabine Dön ve Çekime Başla
            </button>
          </div>
        ) : (
          /* Not Connected: Room Creation / Joining */
          <div className="space-y-6">
            {/* If host has an ID created */}
            {peerId ? (
              <div className="space-y-3.5 p-4 rounded-2xl bg-slate-950/90 border border-rose-500/30">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-rose-400 uppercase tracking-wider">
                    Oda Kodun & Davet Linkin
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                    Oda Hazır
                  </span>
                </div>

                {/* QR Code Direct Join Card */}
                {qrCodeUrl && (
                  <div className="flex flex-col items-center justify-center p-3.5 bg-white rounded-2xl shadow-lg border border-slate-200">
                    <img
                      src={qrCodeUrl}
                      alt="Oda QR Kodu"
                      className="w-40 h-40 object-contain rounded-xl"
                    />
                    <span className="text-xs font-bold text-slate-800 mt-2 flex items-center gap-1.5">
                      <QrCode size={15} className="text-rose-600" />
                      Telefonla Tara ve Direkt Katıl
                    </span>
                    <span className="text-[11px] text-slate-500 text-center mt-0.5">
                      Arkadaşın kamerasını tuttuğunda anında kabine bağlanır.
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between bg-slate-900 px-3 py-2.5 rounded-xl border border-slate-800">
                  <span className="font-mono text-sm font-bold text-white tracking-widest">
                    {peerId}
                  </span>
                  <button
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 px-2.5 py-1.5 rounded-lg transition"
                  >
                    {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    {copied ? 'Kopyalandı' : 'Kodu Kopyala'}
                  </button>
                </div>

                <button
                  onClick={handleCopyLink}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 transition"
                >
                  <Link2 size={16} />
                  Tam Davet Linkini Kopyala
                </button>
              </div>
            ) : (
              <div>
                <button
                  onClick={onCreateRoom}
                  className="w-full py-3.5 px-4 rounded-2xl font-bold bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white shadow-lg shadow-rose-600/20 transition flex items-center justify-center gap-2"
                >
                  <Users size={18} />
                  Yeni Çift Kişilik Oda Oluştur
                </button>
              </div>
            )}

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-800 w-full" />
              <span className="bg-slate-900 px-3 text-xs text-slate-500 uppercase tracking-wider">
                Veya
              </span>
            </div>

            {/* Join Room Form */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-400">
                Arkadaşının Oda Koduna Katıl
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Örn: booth-abc123"
                  value={inputRoomId}
                  onChange={(e) => setInputRoomId(e.target.value.trim())}
                  className="flex-1 bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none font-mono transition"
                />
                <button
                  disabled={!inputRoomId}
                  onClick={() => onJoinRoom(inputRoomId)}
                  className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm rounded-xl text-white transition border border-slate-700"
                >
                  Katıl
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
