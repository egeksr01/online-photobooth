import { useState, useRef } from 'react';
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
} from 'lucide-react';
import type { PhotoboothConfig, FrameColor, PhotoFilter, StickerItem } from '../types/photobooth';
import { generatePhotoboothCanvas, downloadCanvasImage } from '../utils/canvasExporter';

interface PhotoStripCustomizerProps {
  photos: string[];
  onRetake: () => void;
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

export const PhotoStripCustomizer: React.FC<PhotoStripCustomizerProps> = ({ photos, onRetake }) => {
  const [config, setConfig] = useState<PhotoboothConfig>({
    layout: 'strip',
    frameColor: 'black',
    filter: 'normal',
    headerText: 'PHOTOBOOTH',
    footerText: 'Snap Together',
    showDate: true,
    stickers: [],
  });

  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // Sticker drag/placement helper
  const handleAddSticker = (emoji: string) => {
    const newSticker: StickerItem = {
      id: Math.random().toString(36).substring(2, 9),
      emoji,
      x: 35 + Math.random() * 30,
      y: 40 + Math.random() * 40,
      size: 26,
    };
    setConfig((prev) => ({
      ...prev,
      stickers: [...prev.stickers, newSticker],
    }));
  };

  const handleClearStickers = () => {
    setConfig((prev) => ({ ...prev, stickers: [] }));
  };

  // High Resolution Export & Download
  const handleDownload = async () => {
    try {
      setIsExporting(true);
      const canvas = await generatePhotoboothCanvas(photos, config);
      const filename = `photobooth_${new Date().toISOString().slice(0, 10)}_${Date.now().toString().slice(-4)}.png`;
      downloadCanvasImage(canvas, filename);
    } catch (err) {
      console.error('Download error:', err);
      alert('Fotoğraf indirilirken bir hata oluştu.');
    } finally {
      setIsExporting(false);
    }
  };

  // Copy to clipboard
  const handleCopyImage = async () => {
    try {
      const canvas = await generatePhotoboothCanvas(photos, config);
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } catch (err) {
      console.error('Copy to clipboard failed:', err);
      alert('Panoya kopyalama bu tarayıcıda desteklenmiyor.');
    }
  };

  // Color schemes for live preview
  const frameBgStyles: Record<FrameColor, { bg: string; text: string; subtext: string; border: string }> = {
    black: { bg: 'bg-[#101012]', text: 'text-white', subtext: 'text-zinc-400', border: 'border-zinc-800' },
    white: { bg: 'bg-white', text: 'text-zinc-900', subtext: 'text-zinc-500', border: 'border-zinc-200' },
    cream: { bg: 'bg-[#fbf7ee]', text: 'text-stone-800', subtext: 'text-stone-500', border: 'border-stone-300' },
    pink: { bg: 'bg-pink-100', text: 'text-pink-950', subtext: 'text-pink-700', border: 'border-pink-200' },
    navy: { bg: 'bg-slate-900', text: 'text-white', subtext: 'text-slate-400', border: 'border-slate-800' },
  };

  const currentTheme = frameBgStyles[config.frameColor] || frameBgStyles.black;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
      {/* Top Bar Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
            <span>Film Şeridi Tasarımı</span>
            <Sparkles className="text-rose-400 animate-pulse" size={20} />
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            4 kareniz hazır! Çıktı rengini, düzenini ve filtreleri özelleştirip hemen indirin.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          <button
            onClick={onRetake}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            <RotateCcw size={15} />
            Yeniden Çek
          </button>

          <button
            onClick={handleCopyImage}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            {copied ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
            {copied ? 'Kopyalandı!' : 'Kopyala'}
          </button>

          <button
            disabled={isExporting}
            onClick={handleDownload}
            className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-2.5 sm:px-6 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white shadow-lg shadow-rose-500/25 transition disabled:opacity-50"
          >
            <Download size={16} />
            {isExporting ? 'Hazırlanıyor...' : 'Fotoğrafı İndir (.PNG)'}
          </button>
        </div>
      </div>

      {/* Main Workspace: Left Controls, Right Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Left Control Panel (5 Cols) */}
        <div className="lg:col-span-5 space-y-5 sm:space-y-6 bg-slate-900/80 border border-slate-800/80 backdrop-blur-md p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-xl">
          {/* 1. Layout Selection */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Columns size={15} className="text-rose-400" />
              1. Şerit Düzeni (Layout)
            </label>
            <div className="grid grid-cols-3 gap-3">
              <button
                onClick={() => setConfig((p) => ({ ...p, layout: 'strip' }))}
                className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl text-sm font-semibold border transition ${
                  config.layout === 'strip'
                    ? 'bg-rose-500/15 border-rose-500 text-white shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Columns size={18} />
                Alt Alta 4'lü Şerit
              </button>

              <button
                onClick={() => setConfig((p) => ({ ...p, layout: 'grid2x2' }))}
                className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl text-sm font-semibold border transition ${
                  config.layout === 'grid2x2'
                    ? 'bg-rose-500/15 border-rose-500 text-white shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Grid2X2 size={18} />
                Kare 2x2 Grid
              </button>

              <button
                onClick={() => setConfig((p) => ({ ...p, layout: 'film' }))}
                className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl text-sm font-semibold border transition ${
                  config.layout === 'film'
                    ? 'bg-rose-500/15 border-rose-500 text-white shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Sparkles size={18} />
                Klasik Film Şeridi
              </button>
            </div>
          </div>

          {/* 2. Frame Theme Color Selection */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Palette size={15} className="text-rose-400" />
              2. Çerçeve Rengi (Siyah / Beyaz / Pastel)
            </label>
            <div className="grid grid-cols-5 gap-2.5">
              {[
                { id: 'black', label: 'Siyah', color: 'bg-zinc-950 border-zinc-700' },
                { id: 'white', label: 'Beyaz', color: 'bg-white border-zinc-300 text-zinc-900' },
                { id: 'cream', label: 'Krem', color: 'bg-[#fbf7ee] border-stone-300 text-stone-900' },
                { id: 'pink', label: 'Pembe', color: 'bg-pink-200 border-pink-300 text-pink-900' },
                { id: 'navy', label: 'Mavi', color: 'bg-slate-900 border-slate-700' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setConfig((p) => ({ ...p, frameColor: item.id as FrameColor }))}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border text-xs font-medium transition ${
                    config.frameColor === item.id
                      ? 'ring-2 ring-rose-500 border-transparent scale-105'
                      : 'border-slate-800 hover:border-slate-700 opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-lg border shadow-sm ${item.color}`} />
                  <span className="text-[11px] text-slate-300">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Photo Filter Selection */}
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 mb-3">
              <Sliders size={15} className="text-rose-400" />
              3. Fotoğraf Filtresi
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
                      ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Text & Date Customization */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Type size={15} className="text-rose-400" />
              4. Başlık ve Dipnot
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Üst Başlık</span>
                <input
                  type="text"
                  value={config.headerText}
                  onChange={(e) => setConfig((p) => ({ ...p, headerText: e.target.value }))}
                  placeholder="PHOTOBOOTH"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Alt Açıklama</span>
                <input
                  type="text"
                  value={config.footerText}
                  onChange={(e) => setConfig((p) => ({ ...p, footerText: e.target.value }))}
                  placeholder="Anımız / Tarih"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 outline-none"
                />
              </div>
            </div>

            {/* Date stamp toggle */}
            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={config.showDate}
                onChange={(e) => setConfig((p) => ({ ...p, showDate: e.target.checked }))}
                className="rounded border-slate-700 text-rose-500 focus:ring-0 w-4 h-4"
              />
              <Calendar size={14} className="text-rose-400" />
              <span>Günün tarih ve saatini şeride yaz</span>
            </label>
          </div>

          {/* 5. Stickers & Emojis */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Smile size={15} className="text-rose-400" />
                5. Sevimli Çıkartmalar (Stickers)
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
            <div className="flex flex-wrap gap-2 p-2.5 bg-slate-950 rounded-2xl border border-slate-800">
              {AVAILABLE_STICKERS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => handleAddSticker(emoji)}
                  className="w-9 h-9 flex items-center justify-center text-lg rounded-xl hover:bg-slate-800 hover:scale-110 active:scale-95 transition"
                  title="Şeride ekle"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              İstediğiniz emojilere basarak fotoğraf şeridinizin üzerine çıkartma yerleştirebilirsiniz.
            </p>
          </div>
        </div>

        {/* Right Live Photostrip Viewport (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div
            ref={previewRef}
            className="w-full flex items-center justify-center p-4 md:p-8 bg-slate-950/60 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl relative"
          >
            {/* Live Photostrip Mockup */}
            {config.layout === 'strip' ? (
              /* 1x4 Vertical Strip Preview */
              <div
                className={`relative w-full max-w-[340px] ${currentTheme.bg} p-5 rounded-2xl border ${currentTheme.border} shadow-2xl transition-all duration-300`}
              >
                {/* Header text */}
                {config.headerText && (
                  <div
                    className={`text-center font-bold tracking-[0.25em] text-sm mb-4 ${currentTheme.text}`}
                  >
                    {config.headerText.toUpperCase()}
                  </div>
                )}

                {/* 4 Photos Vertical */}
                <div className="space-y-3">
                  {photos.slice(0, 4).map((photo, index) => (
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

                {/* Footer text */}
                <div className="mt-5 text-center space-y-1">
                  {config.footerText && (
                    <p className={`font-serif italic text-base font-semibold ${currentTheme.text}`}>
                      {config.footerText}
                    </p>
                  )}
                  {config.showDate && (
                    <p className={`font-mono text-[11px] tracking-widest ${currentTheme.subtext}`}>
                      ★ {new Date().toLocaleDateString('tr-TR')} • {new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} ★
                    </p>
                  )}
                  <p className={`text-[9px] font-bold tracking-widest pt-2 ${currentTheme.subtext}`}>
                    SNAP TOGETHER PHOTOBOOTH
                  </p>
                </div>

                {/* Stickers rendered overlay */}
                {config.stickers.map((s) => (
                  <span
                    key={s.id}
                    className="absolute select-none pointer-events-none drop-shadow-md"
                    style={{
                      left: `${s.x}%`,
                      top: `${s.y}%`,
                      fontSize: `${s.size}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {s.emoji}
                  </span>
                ))}
              </div>
            ) : config.layout === 'film' ? (
              /* Classic 35mm Side-Perforated Film Strip Preview */
              <div className="relative w-full max-w-[360px]">
                {/* Film strip container */}
                <div
                  className={`relative flex ${currentTheme.bg} rounded-xl border ${currentTheme.border} shadow-2xl transition-all duration-300 overflow-hidden py-4 px-1.5`}
                >
                  {/* Left Sprocket Holes Column */}
                  <div className="flex flex-col justify-between py-2 px-1 shrink-0 gap-4">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div
                        key={`left-${i}`}
                        className={`w-2.5 h-4 rounded-[3px] border ${
                          config.frameColor === 'white' || config.frameColor === 'cream' || config.frameColor === 'pink'
                            ? 'bg-zinc-900/20 border-black/15'
                            : 'bg-slate-950/95 border-white/20'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Center Film Content */}
                  <div className="flex-1 px-2.5">
                    {/* Header text */}
                    {config.headerText && (
                      <div className={`text-center font-bold tracking-[0.25em] text-xs mb-3 ${currentTheme.text}`}>
                        {config.headerText.toUpperCase()}
                      </div>
                    )}

                    {/* 4 Photos Vertical */}
                    <div className="space-y-3">
                      {photos.slice(0, 4).map((photo, index) => (
                        <div key={index} className="relative">
                          <div className="relative w-full aspect-[4/3] rounded-[3px] overflow-hidden bg-black/20 border border-black/40 shadow-inner">
                            <img
                              src={photo}
                              alt={`Pose ${index + 1}`}
                              className="w-full h-full object-cover"
                              style={{ filter: FILTER_CSS_MAP[config.filter] }}
                            />
                          </div>
                          {/* Kodak-style Frame number */}
                          <div className={`flex justify-between items-center mt-0.5 px-0.5 text-[8px] font-mono ${currentTheme.subtext}`}>
                            <span>KODAK 400</span>
                            <span>{index + 1}A</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Footer text */}
                    <div className="mt-4 text-center space-y-1 pb-1">
                      {config.footerText && (
                        <p className={`font-serif italic text-base font-semibold ${currentTheme.text}`}>
                          {config.footerText}
                        </p>
                      )}
                      {config.showDate && (
                        <p className={`font-mono text-[10px] tracking-widest ${currentTheme.subtext}`}>
                          ★ {new Date().toLocaleDateString('tr-TR')} • {new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} ★
                        </p>
                      )}
                      <p className={`text-[8px] font-bold tracking-widest pt-1 ${currentTheme.subtext}`}>
                        SNAP TOGETHER PHOTOBOOTH
                      </p>
                    </div>
                  </div>

                  {/* Right Sprocket Holes Column */}
                  <div className="flex flex-col justify-between py-2 px-1 shrink-0 gap-4">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div
                        key={`right-${i}`}
                        className={`w-2.5 h-4 rounded-[3px] border ${
                          config.frameColor === 'white' || config.frameColor === 'cream' || config.frameColor === 'pink'
                            ? 'bg-zinc-900/20 border-black/15'
                            : 'bg-slate-950/95 border-white/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Stickers rendered overlay */}
                {config.stickers.map((s) => (
                  <span
                    key={s.id}
                    className="absolute select-none pointer-events-none drop-shadow-md"
                    style={{
                      left: `${s.x}%`,
                      top: `${s.y}%`,
                      fontSize: `${s.size}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {s.emoji}
                  </span>
                ))}
              </div>
            ) : (
              /* 2x2 Kare Grid Preview */
              <div
                className={`relative w-full max-w-[480px] ${currentTheme.bg} p-6 rounded-3xl border ${currentTheme.border} shadow-2xl transition-all duration-300`}
              >
                {/* Header text */}
                {config.headerText && (
                  <div
                    className={`text-center font-bold tracking-[0.28em] text-base mb-5 ${currentTheme.text}`}
                  >
                    {config.headerText.toUpperCase()}
                  </div>
                )}

                {/* 2x2 Grid */}
                <div className="grid grid-cols-2 gap-3.5">
                  {photos.slice(0, 4).map((photo, index) => (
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

                {/* Footer text */}
                <div className="mt-6 text-center space-y-1">
                  {config.footerText && (
                    <p className={`font-serif italic text-lg font-semibold ${currentTheme.text}`}>
                      {config.footerText}
                    </p>
                  )}
                  {config.showDate && (
                    <p className={`font-mono text-xs tracking-widest ${currentTheme.subtext}`}>
                      ★ {new Date().toLocaleDateString('tr-TR')} • {new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} ★
                    </p>
                  )}
                  <p className={`text-[10px] font-bold tracking-widest pt-2 ${currentTheme.subtext}`}>
                    SNAP TOGETHER PHOTOBOOTH
                  </p>
                </div>

                {/* Stickers rendered overlay */}
                {config.stickers.map((s) => (
                  <span
                    key={s.id}
                    className="absolute select-none pointer-events-none drop-shadow-md"
                    style={{
                      left: `${s.x}%`,
                      top: `${s.y}%`,
                      fontSize: `${s.size}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {s.emoji}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
