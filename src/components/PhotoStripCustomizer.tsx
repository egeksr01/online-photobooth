import { useState, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Download,
  RotateCcw,
  Sparkles,
  Palette,
  Columns,
  Grid2X2,
  Sliders,
  Type,
  Calendar,
  Smile,
  Trash2,
  Check,
  Copy,
  Film,
} from 'lucide-react';
import type { PhotoboothConfig, FrameColor, PhotoFilter, StickerItem, StripLayout } from '../types/photobooth';
import { generatePhotoboothCanvas, downloadCanvasImage } from '../utils/canvasExporter';

interface PhotoStripCustomizerProps {
  photos: string[];
  onRetake: () => void;
  onRetakeFirstHalf: () => void;
  onRetakeSecondHalf: () => void;
}

const AVAILABLE_STICKERS = ['❤️', '✨', '🌸', '📸', '✌️', '🎀', '🧸', '🎞️', '🥂', '🕶️', '⭐', '🦋'];

const FILTER_CSS_MAP: Record<PhotoFilter, string> = {
  normal: 'none',
  bw: 'grayscale(100%) contrast(115%) brightness(105%)',
  vintage: 'sepia(40%) contrast(110%) brightness(105%) saturate(85%)',
  warm: 'sepia(20%) saturate(135%) contrast(105%) brightness(102%)',
  cool: 'saturate(85%) hue-rotate(190deg) brightness(104%) contrast(105%)',
  soft: 'brightness(108%) contrast(95%) saturate(110%)',
};

export const PhotoStripCustomizer: React.FC<PhotoStripCustomizerProps> = ({
  photos,
  onRetake,
  onRetakeFirstHalf,
  onRetakeSecondHalf,
}) => {
  const has8Photos = photos.length > 4;
  const [selectedHalf, setSelectedHalf] = useState<'first' | 'second'>('first');

  const [config, setConfig] = useState<PhotoboothConfig>({
    layout: has8Photos ? 'film8' : 'film',
    frameColor: 'black',
    filter: 'normal',
    headerText: 'PHOTOBOOTH',
    footerText: 'Snap Together',
    showDate: true,
    stickers: [],
  });

  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const draggingStickerIdRef = useRef<string | null>(null);

  const is8Layout = config.layout === 'film8' || config.layout === 'strip8';
  const activePhotos = is8Layout
    ? photos.slice(0, 8)
    : selectedHalf === 'second' && photos.length > 4
    ? photos.slice(4, 8)
    : photos.slice(0, 4);

  const handleAddSticker = (emoji: string) => {
    const newSticker: StickerItem = {
      id: Math.random().toString(36).substring(2, 9),
      emoji,
      x: 50,
      y: 50,
      size: 28,
    };
    setConfig((prev) => ({
      ...prev,
      stickers: [...prev.stickers, newSticker],
    }));
    setSelectedStickerId(newSticker.id);
  };

  const handleClearStickers = () => {
    setConfig((prev) => ({ ...prev, stickers: [] }));
    setSelectedStickerId(null);
  };

  const handleRemoveSticker = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.id !== id),
    }));
    if (selectedStickerId === id) {
      setSelectedStickerId(null);
    }
  };

  const handleStickerSizeChange = (id: string, size: number) => {
    setConfig((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, size } : s)),
    }));
  };

  const updateStickerPosition = (id: string, clientX: number, clientY: number) => {
    const container = previewContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const sticker = config.stickers.find((s) => s.id === id);
    const padX = sticker ? Math.min(50, (sticker.size / 2 / rect.width) * 100) : 0;
    const padY = sticker ? Math.min(50, (sticker.size / 2 / rect.height) * 100) : 0;

    const x = Math.max(padX, Math.min(100 - padX, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(padY, Math.min(100 - padY, ((clientY - rect.top) / rect.height) * 100));

    setConfig((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, x, y } : s)),
    }));
  };

  const handleStickerPointerDown = (e: ReactPointerEvent<HTMLDivElement>, id: string) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerId(id);
    draggingStickerIdRef.current = id;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStickerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const id = draggingStickerIdRef.current;
    if (!id) return;
    updateStickerPosition(id, e.clientX, e.clientY);
  };

  const handleStickerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingStickerIdRef.current) {
      draggingStickerIdRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const selectedSticker = config.stickers.find((s) => s.id === selectedStickerId) ?? null;

  const renderStickers = () =>
    config.stickers.map((s) => {
      const isSelected = s.id === selectedStickerId;
      return (
        <div
          key={s.id}
          onPointerDown={(e) => handleStickerPointerDown(e, s.id)}
          onPointerMove={handleStickerPointerMove}
          onPointerUp={handleStickerPointerUp}
          onPointerCancel={handleStickerPointerUp}
          onClick={(e) => e.stopPropagation()}
          className={`absolute select-none cursor-grab active:cursor-grabbing touch-none drop-shadow-md z-20 transition-shadow ${
            isSelected ? 'ring-2 ring-rose-400/90 rounded-lg bg-black/15 px-1' : ''
          }`}
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            fontSize: `${s.size}px`,
            lineHeight: 1,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <span>{s.emoji}</span>
          {isSelected && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleRemoveSticker(s.id);
              }}
              className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center justify-center shadow-md"
              title="Çıkartmayı sil"
            >
              ×
            </button>
          )}
        </div>
      );
    });

  const handleDownload = async () => {
    try {
      setIsExporting(true);
      const canvas = await generatePhotoboothCanvas(activePhotos, config);
      const filename = `photobooth_${new Date().toISOString().slice(0, 10)}_${Date.now().toString().slice(-4)}.png`;
      downloadCanvasImage(canvas, filename);
    } catch (err) {
      console.error('Download error:', err);
      alert('Fotoğraf indirilirken bir hata oluştu.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyImage = async () => {
    try {
      const canvas = await generatePhotoboothCanvas(activePhotos, config);
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } catch (err) {
      console.error('Copy to clipboard failed:', err);
      alert('Panoya kopyalama bu tarayıcıda desteklenmiyor.');
    }
  };

  const frameBgStyles: Record<FrameColor, { bg: string; text: string; subtext: string; border: string }> = {
    black: { bg: 'bg-[#101012]', text: 'text-white', subtext: 'text-zinc-400', border: 'border-zinc-800' },
    white: { bg: 'bg-white', text: 'text-zinc-900', subtext: 'text-zinc-500', border: 'border-zinc-200' },
    cream: { bg: 'bg-[#fbf7ee]', text: 'text-stone-800', subtext: 'text-stone-500', border: 'border-stone-300' },
    pink: { bg: 'bg-pink-100', text: 'text-pink-950', subtext: 'text-pink-700', border: 'border-pink-200' },
    navy: { bg: 'bg-slate-900', text: 'text-white', subtext: 'text-slate-400', border: 'border-slate-800' },
  };

  const currentTheme = frameBgStyles[config.frameColor] || frameBgStyles.black;
  const isLightFrame =
    config.frameColor === 'white' || config.frameColor === 'cream' || config.frameColor === 'pink';

  const dateText = `★ ${new Date().toLocaleDateString('tr-TR')} • ${new Date().toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  })} ★`;

  const layoutOptions: { id: StripLayout; label: string; icon: React.ReactNode }[] = [
    ...(has8Photos
      ? [
          { id: 'film8' as StripLayout, label: '8\'li Film (4+4)', icon: <Film size={15} /> },
          { id: 'strip8' as StripLayout, label: '8\'li Şerit (4+4)', icon: <Columns size={15} /> },
        ]
      : []),
    { id: 'film', label: '4\'lü Film', icon: <Film size={15} /> },
    { id: 'strip', label: '4\'lü Şerit', icon: <Columns size={15} /> },
    { id: 'grid2x2', label: '2x2 Kare', icon: <Grid2X2 size={15} /> },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      {/* Top Bar Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 bg-slate-900/60 border border-white/[0.07] backdrop-blur-xl p-4 sm:p-5 rounded-3xl shadow-xl">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2 font-['Outfit']">
            <span>Film Şeridi Stüdyosu</span>
            <Sparkles className="text-rose-400 animate-pulse" size={19} />
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {photos.length} kareniz hazır! Beğenmediğiniz yarıyı tek tuşla tekrar çekebilir veya hemen indirebilirsiniz.
          </p>
        </div>

        {/* Action Buttons including 1st/2nd Half Retake */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRetakeFirstHalf}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/30 transition"
          >
            <RotateCcw size={13} />
            <span>1. Yarıyı Tekrar Çek</span>
          </button>

          <button
            onClick={onRetakeSecondHalf}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-500/30 transition"
          >
            <RotateCcw size={13} />
            <span>2. Yarıyı Tekrar Çek</span>
          </button>

          <button
            onClick={onRetake}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition"
          >
            <RotateCcw size={13} />
            <span>Tümü</span>
          </button>

          <button
            onClick={handleCopyImage}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            <span>{copied ? 'Kopyalandı!' : 'Kopyala'}</span>
          </button>

          <button
            disabled={isExporting}
            onClick={handleDownload}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 hover:from-rose-400 hover:to-fuchsia-500 text-white shadow-lg shadow-rose-500/25 transition disabled:opacity-50"
          >
            <Download size={15} />
            <span>{isExporting ? 'Hazırlanıyor...' : 'İndir (.PNG)'}</span>
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Panel */}
        <div className="lg:col-span-5 space-y-5 bg-slate-900/70 border border-white/[0.08] backdrop-blur-xl p-4 sm:p-6 rounded-3xl shadow-2xl">
          {/* 1. Layout Selection */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Columns size={15} className="text-rose-400" />
              1. Şerit Düzeni
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {layoutOptions.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setConfig((p) => ({ ...p, layout: opt.id }))}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                    config.layout === opt.id
                      ? 'bg-rose-500/20 border-rose-500 text-white shadow-md shadow-rose-500/15'
                      : 'bg-slate-950/80 border-white/[0.06] text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            {!is8Layout && has8Photos && (
              <div className="flex items-center gap-2 mt-2.5 p-1 bg-slate-950 rounded-xl border border-white/[0.06]">
                <button
                  onClick={() => setSelectedHalf('first')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                    selectedHalf === 'first' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  1. Yarı (1–4)
                </button>
                <button
                  onClick={() => setSelectedHalf('second')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                    selectedHalf === 'second' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  2. Yarı (5–8)
                </button>
              </div>
            )}
          </div>

          {/* 2. Frame Theme Color */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Palette size={15} className="text-rose-400" />
              2. Çerçeve Rengi
            </label>
            <div className="grid grid-cols-5 gap-2">
              {[
                { id: 'black', label: 'Siyah', color: 'bg-zinc-950 border-zinc-700' },
                { id: 'white', label: 'Beyaz', color: 'bg-white border-zinc-300' },
                { id: 'cream', label: 'Krem', color: 'bg-[#fbf7ee] border-stone-300' },
                { id: 'pink', label: 'Pembe', color: 'bg-pink-200 border-pink-300' },
                { id: 'navy', label: 'Mavi', color: 'bg-slate-900 border-slate-700' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setConfig((p) => ({ ...p, frameColor: item.id as FrameColor }))}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border text-xs font-medium transition ${
                    config.frameColor === item.id
                      ? 'ring-2 ring-rose-500 border-transparent scale-105 bg-white/5'
                      : 'border-white/[0.06] hover:border-white/20 opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-lg border shadow-sm ${item.color}`} />
                  <span className="text-[11px] text-slate-300">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Photo Filter */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Sliders size={15} className="text-rose-400" />
              3. Renk Filtresi
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'normal', label: 'Doğal' },
                { id: 'bw', label: 'Siyah & Beyaz' },
                { id: 'vintage', label: 'Vintage Film' },
                { id: 'warm', label: 'Sıcak Işık' },
                { id: 'cool', label: 'Soğuk Ton' },
                { id: 'soft', label: 'Yumuşak' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setConfig((p) => ({ ...p, filter: f.id as PhotoFilter }))}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                    config.filter === f.id
                      ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                      : 'bg-slate-950/80 border-white/[0.06] text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Text & Date */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Type size={15} className="text-rose-400" />
              4. Başlık ve Dipnot
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Üst Başlık</span>
                <input
                  type="text"
                  value={config.headerText}
                  onChange={(e) => setConfig((p) => ({ ...p, headerText: e.target.value }))}
                  placeholder="PHOTOBOOTH"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Alt Açıklama</span>
                <input
                  type="text"
                  value={config.footerText}
                  onChange={(e) => setConfig((p) => ({ ...p, footerText: e.target.value }))}
                  placeholder="Anımız / Tarih"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={config.showDate}
                onChange={(e) => setConfig((p) => ({ ...p, showDate: e.target.checked }))}
                className="rounded border-slate-700 text-rose-500 focus:ring-0 w-4 h-4"
              />
              <Calendar size={14} className="text-rose-400" />
              <span>Tarih ve saati şeride yaz</span>
            </label>
          </div>

          {/* 5. Stickers */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Smile size={15} className="text-rose-400" />
                5. Çıkartmalar
              </label>
              {config.stickers.length > 0 && (
                <button
                  onClick={handleClearStickers}
                  className="text-[11px] text-red-400 hover:text-red-300 flex items-center gap-1"
                >
                  <Trash2 size={12} />
                  Temizle ({config.stickers.length})
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-950/80 rounded-2xl border border-white/[0.06]">
              {AVAILABLE_STICKERS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => handleAddSticker(emoji)}
                  className="w-9 h-9 flex items-center justify-center text-lg rounded-xl hover:bg-slate-800 hover:scale-110 active:scale-95 transition"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1.5">
              <span className="text-rose-400">↔</span>
              Çıkartmayı ekleyip sürükleyerek istediğin yere taşı, boyutunu ayarla.
            </p>
          </div>
        </div>

        {/* Right Live Preview Viewport */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div
            ref={previewRef}
            className="w-full flex flex-col items-center justify-center p-4 md:p-8 bg-slate-950/60 border border-white/[0.08] rounded-3xl overflow-hidden shadow-2xl relative"
            onClick={() => setSelectedStickerId(null)}
          >
            {/* Sticker Controls Bar (if a sticker is selected) */}
            {selectedSticker && (
              <div
                className="mb-4 flex items-center gap-3 bg-slate-900/95 border border-rose-500/30 px-3.5 py-2 rounded-2xl shadow-xl z-30 backdrop-blur-md"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-xl">{selectedSticker.emoji}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-300">Boyut:</span>
                  <input
                    type="range"
                    min="16"
                    max="64"
                    value={selectedSticker.size}
                    onChange={(e) => handleStickerSizeChange(selectedSticker.id, Number(e.target.value))}
                    className="w-24 accent-rose-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                  />
                  <span className="text-[11px] font-mono text-rose-300 w-6">{selectedSticker.size}px</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveSticker(selectedSticker.id)}
                  className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-lg text-xs font-semibold transition"
                >
                  Sil
                </button>
              </div>
            )}

            <div className="relative w-full flex items-center justify-center">
            {config.layout === 'film8' || config.layout === 'strip8' ? (
              /* 4+4 Double Strip (Film or Clean) */
              <div ref={previewContainerRef} className="relative w-full max-w-[520px]">
                <div
                  className={`relative flex ${currentTheme.bg} rounded-2xl border ${currentTheme.border} shadow-2xl transition-all duration-300 overflow-hidden ${
                    config.layout === 'film8' ? 'py-4 px-1.5' : 'p-5'
                  }`}
                >
                  {config.layout === 'film8' && (
                    <div className="flex flex-col justify-between py-1 px-1 shrink-0 gap-3">
                      {Array.from({ length: 18 }).map((_, i) => (
                        <div
                          key={`l8-${i}`}
                          className={`w-2.5 h-4 rounded-[3px] border ${
                            isLightFrame ? 'bg-zinc-900/20 border-black/15' : 'bg-slate-950/95 border-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  <div className={`flex-1 ${config.layout === 'film8' ? 'px-2.5' : ''}`}>
                    {config.headerText && (
                      <div className={`text-center font-bold tracking-[0.26em] text-sm mb-3.5 ${currentTheme.text}`}>
                        {config.headerText.toUpperCase()}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      {/* Left Column: 1. Yarı (1–4) */}
                      <div className="space-y-2.5">
                        {activePhotos.slice(0, 4).map((photo, index) => (
                          <div key={index}>
                            <div
                              className={`relative w-full aspect-[4/3] overflow-hidden bg-black/15 border border-black/25 ${
                                config.layout === 'film8' ? 'rounded-[3px]' : 'rounded-lg'
                              }`}
                            >
                              <img
                                src={photo}
                                alt={`Poz ${index + 1}`}
                                className="w-full h-full object-cover"
                                style={{ filter: FILTER_CSS_MAP[config.filter] }}
                              />
                            </div>
                            {config.layout === 'film8' && (
                              <div className={`flex justify-between mt-0.5 text-[7px] font-mono ${currentTheme.subtext}`}>
                                <span>KODAK 400</span>
                                <span>{index + 1}A</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Right Column: 2. Yarı (5–8) */}
                      <div className="space-y-2.5">
                        {activePhotos.slice(4, 8).map((photo, index) => (
                          <div key={index + 4}>
                            <div
                              className={`relative w-full aspect-[4/3] overflow-hidden bg-black/15 border border-black/25 ${
                                config.layout === 'film8' ? 'rounded-[3px]' : 'rounded-lg'
                              }`}
                            >
                              <img
                                src={photo}
                                alt={`Poz ${index + 5}`}
                                className="w-full h-full object-cover"
                                style={{ filter: FILTER_CSS_MAP[config.filter] }}
                              />
                            </div>
                            {config.layout === 'film8' && (
                              <div className={`flex justify-between mt-0.5 text-[7px] font-mono ${currentTheme.subtext}`}>
                                <span>KODAK 400</span>
                                <span>{index + 5}A</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 text-center space-y-1">
                      {config.footerText && (
                        <p className={`font-serif italic text-base font-semibold ${currentTheme.text}`}>
                          {config.footerText}
                        </p>
                      )}
                      {config.showDate && (
                        <p className={`font-mono text-[10px] tracking-widest ${currentTheme.subtext}`}>{dateText}</p>
                      )}
                      <p className={`text-[8px] font-bold tracking-widest pt-1 ${currentTheme.subtext}`}>
                        SNAP TOGETHER PHOTOBOOTH
                      </p>
                    </div>
                  </div>

                  {config.layout === 'film8' && (
                    <div className="flex flex-col justify-between py-1 px-1 shrink-0 gap-3">
                      {Array.from({ length: 18 }).map((_, i) => (
                        <div
                          key={`r8-${i}`}
                          className={`w-2.5 h-4 rounded-[3px] border ${
                            isLightFrame ? 'bg-zinc-900/20 border-black/15' : 'bg-slate-950/95 border-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {renderStickers()}
              </div>
            ) : config.layout === 'strip' ? (
              <div
                ref={previewContainerRef}
                className={`relative w-full max-w-[340px] ${currentTheme.bg} p-5 rounded-2xl border ${currentTheme.border} shadow-2xl transition-all duration-300`}
              >
                {config.headerText && (
                  <div className={`text-center font-bold tracking-[0.25em] text-sm mb-4 ${currentTheme.text}`}>
                    {config.headerText.toUpperCase()}
                  </div>
                )}
                <div className="space-y-3">
                  {activePhotos.slice(0, 4).map((photo, index) => (
                    <div
                      key={index}
                      className="relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-black/10 border border-black/5 shadow-inner"
                    >
                      <img
                        src={photo}
                        alt={`Pose ${index + 1}`}
                        className="w-full h-full object-cover"
                        style={{ filter: FILTER_CSS_MAP[config.filter] }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-5 text-center space-y-1">
                  {config.footerText && (
                    <p className={`font-serif italic text-base font-semibold ${currentTheme.text}`}>
                      {config.footerText}
                    </p>
                  )}
                  {config.showDate && (
                    <p className={`font-mono text-[11px] tracking-widest ${currentTheme.subtext}`}>{dateText}</p>
                  )}
                  <p className={`text-[9px] font-bold tracking-widest pt-2 ${currentTheme.subtext}`}>
                    SNAP TOGETHER PHOTOBOOTH
                  </p>
                </div>
                {renderStickers()}
              </div>
            ) : config.layout === 'film' ? (
              <div ref={previewContainerRef} className="relative w-full max-w-[360px]">
                <div
                  className={`relative flex ${currentTheme.bg} rounded-xl border ${currentTheme.border} shadow-2xl transition-all duration-300 overflow-hidden py-4 px-1.5`}
                >
                  <div className="flex flex-col justify-between py-1 px-1 shrink-0 gap-3">
                    {Array.from({ length: 18 }).map((_, i) => (
                      <div
                        key={`left-${i}`}
                        className={`w-2.5 h-4 rounded-[3px] border ${
                          isLightFrame ? 'bg-zinc-900/20 border-black/15' : 'bg-slate-950/95 border-white/20'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex-1 px-2.5">
                    {config.headerText && (
                      <div className={`text-center font-bold tracking-[0.25em] text-xs mb-3 ${currentTheme.text}`}>
                        {config.headerText.toUpperCase()}
                      </div>
                    )}
                    <div className="space-y-3">
                      {activePhotos.slice(0, 4).map((photo, index) => (
                        <div key={index}>
                          <div className="relative w-full aspect-[4/3] rounded-[3px] overflow-hidden bg-black/20 border border-black/40 shadow-inner">
                            <img
                              src={photo}
                              alt={`Pose ${index + 1}`}
                              className="w-full h-full object-cover"
                              style={{ filter: FILTER_CSS_MAP[config.filter] }}
                            />
                          </div>
                          <div className={`flex justify-between items-center mt-0.5 px-0.5 text-[8px] font-mono ${currentTheme.subtext}`}>
                            <span>KODAK 400</span>
                            <span>{index + 1}A</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 text-center space-y-1 pb-1">
                      {config.footerText && (
                        <p className={`font-serif italic text-base font-semibold ${currentTheme.text}`}>
                          {config.footerText}
                        </p>
                      )}
                      {config.showDate && (
                        <p className={`font-mono text-[10px] tracking-widest ${currentTheme.subtext}`}>{dateText}</p>
                      )}
                      <p className={`text-[8px] font-bold tracking-widest pt-1 ${currentTheme.subtext}`}>
                        SNAP TOGETHER PHOTOBOOTH
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col justify-between py-1 px-1 shrink-0 gap-3">
                    {Array.from({ length: 18 }).map((_, i) => (
                      <div
                        key={`right-${i}`}
                        className={`w-2.5 h-4 rounded-[3px] border ${
                          isLightFrame ? 'bg-zinc-900/20 border-black/15' : 'bg-slate-950/95 border-white/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {renderStickers()}
              </div>
            ) : (
              <div
                ref={previewContainerRef}
                className={`relative w-full max-w-[480px] ${currentTheme.bg} p-6 rounded-3xl border ${currentTheme.border} shadow-2xl transition-all duration-300`}
              >
                {config.headerText && (
                  <div className={`text-center font-bold tracking-[0.28em] text-base mb-5 ${currentTheme.text}`}>
                    {config.headerText.toUpperCase()}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3.5">
                  {activePhotos.slice(0, 4).map((photo, index) => (
                    <div
                      key={index}
                      className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-black/10 border border-black/5 shadow-inner"
                    >
                      <img
                        src={photo}
                        alt={`Pose ${index + 1}`}
                        className="w-full h-full object-cover"
                        style={{ filter: FILTER_CSS_MAP[config.filter] }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-6 text-center space-y-1">
                  {config.footerText && (
                    <p className={`font-serif italic text-lg font-semibold ${currentTheme.text}`}>
                      {config.footerText}
                    </p>
                  )}
                  {config.showDate && (
                    <p className={`font-mono text-xs tracking-widest ${currentTheme.subtext}`}>{dateText}</p>
                  )}
                  <p className={`text-[10px] font-bold tracking-widest pt-2 ${currentTheme.subtext}`}>
                    SNAP TOGETHER PHOTOBOOTH
                  </p>
                </div>
                {renderStickers()}
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
