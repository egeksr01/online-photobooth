import type { PhotoboothConfig, PhotoFilter } from '../types/photobooth';

const FILTER_CANVAS_MAP: Record<PhotoFilter, string> = {
  normal: 'none',
  bw: 'grayscale(100%) contrast(115%) brightness(105%)',
  vintage: 'sepia(40%) contrast(110%) brightness(105%) saturate(85%)',
  warm: 'sepia(20%) saturate(135%) contrast(105%) brightness(102%)',
  cool: 'saturate(85%) hue-rotate(190deg) brightness(104%) contrast(105%)',
  soft: 'brightness(108%) contrast(95%) saturate(110%)',
};

const FRAME_BG_COLORS: Record<string, { bg: string; text: string; subtext: string; border?: string }> = {
  black: { bg: '#101012', text: '#ffffff', subtext: '#a1a1aa', border: '#27272a' },
  white: { bg: '#ffffff', text: '#18181b', subtext: '#71717a', border: '#e4e4e7' },
  cream: { bg: '#fbf7ee', text: '#292524', subtext: '#78716c', border: '#e7e5e4' },
  pink: { bg: '#fce7f3', text: '#831843', subtext: '#be185d', border: '#fbcfe8' },
  navy: { bg: '#090d16', text: '#ffffff', subtext: '#94a3b8', border: '#1e293b' },
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

/**
 * Draws an image with object-fit: cover into the specified rect
 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0
) {
  ctx.save();
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
  }

  const imgRatio = img.width / img.height;
  const targetRatio = w / h;
  let sWidth = img.width;
  let sHeight = img.height;
  let sx = 0;
  let sy = 0;

  if (imgRatio > targetRatio) {
    // Image is wider than target
    sWidth = img.height * targetRatio;
    sx = (img.width - sWidth) / 2;
  } else {
    // Image is taller than target
    sHeight = img.width / targetRatio;
    sy = (img.height - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, x, y, w, h);
  ctx.restore();
}

/**
 * Generate full-resolution photobooth strip on Canvas
 */
export async function generatePhotoboothCanvas(
  photos: string[],
  config: PhotoboothConfig
): Promise<HTMLCanvasElement> {
  const images = await Promise.all(photos.map(loadImage));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas context');

  const colorScheme = FRAME_BG_COLORS[config.frameColor] || FRAME_BG_COLORS.black;

  if (config.layout === 'film') {
    // Classic Film Strip Layout
    const width = 1200;
    const padding = 70;
    const sprocketHeight = 50;
    const sprocketWidth = 36;
    const sprocketGap = 10;
    const gap = 35;
    const photoWidth = width - padding * 2;
    const photoHeight = Math.round(photoWidth * 0.72);
    const headerHeight = config.headerText ? 120 : 60;
    const footerHeight = 220;
    const totalHeight = sprocketHeight + headerHeight + 4 * photoHeight + 3 * gap + footerHeight + sprocketHeight;

    canvas.width = width;
    canvas.height = totalHeight;

    // Background
    ctx.fillStyle = colorScheme.bg;
    ctx.fillRect(0, 0, width, totalHeight);

    // Draw sprocket holes (top)
    const numSprockets = 10;
    const sprocketAreaWidth = width - 40;
    const sprocketSpacing = sprocketAreaWidth / numSprockets;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    for (let i = 0; i < numSprockets; i++) {
      const sx = 20 + i * sprocketSpacing + (sprocketSpacing - sprocketWidth) / 2;
      ctx.beginPath();
      ctx.roundRect(sx, sprocketGap, sprocketWidth, sprocketHeight - sprocketGap * 2, 4);
      ctx.fill();
    }

    // Draw sprocket holes (bottom)
    for (let i = 0; i < numSprockets; i++) {
      const sx = 20 + i * sprocketSpacing + (sprocketSpacing - sprocketWidth) / 2;
      ctx.beginPath();
      ctx.roundRect(sx, totalHeight - sprocketHeight + sprocketGap, sprocketWidth, sprocketHeight - sprocketGap * 2, 4);
      ctx.fill();
    }

    // Header Text
    let currentY = sprocketHeight + 20;
    if (config.headerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '700 38px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '6px';
      ctx.fillText(config.headerText.toUpperCase(), width / 2, currentY + 45);
      currentY += headerHeight;
    } else {
      currentY += 20;
    }

    // Draw 4 Photos
    images.slice(0, 4).forEach((img, i) => {
      const y = currentY + i * (photoHeight + gap);

      ctx.save();
      ctx.filter = FILTER_CANVAS_MAP[config.filter] || 'none';
      drawImageCover(ctx, img, padding, y, photoWidth, photoHeight, 4);
      ctx.restore();

      // Thicker film-style border
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(padding, y, photoWidth, photoHeight, 4);
      ctx.stroke();

      // Frame number label
      ctx.fillStyle = colorScheme.subtext;
      ctx.font = '500 16px "Courier New", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${i + 1}A`, width - padding + 30, y + 20);
    });

    // Footer Area
    const footerY = currentY + 4 * photoHeight + 3 * gap + 50;

    if (config.footerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '600 36px "Playfair Display", serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '2px';
      ctx.fillText(config.footerText, width / 2, footerY + 30);
    }

    if (config.showDate) {
      const now = new Date();
      const dateStr = now.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

      ctx.fillStyle = colorScheme.subtext;
      ctx.font = '500 24px "Outfit", monospace';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '3px';
      ctx.fillText(`★ ${dateStr} • ${timeStr} ★`, width / 2, footerY + (config.footerText ? 85 : 45));
    }

    ctx.fillStyle = colorScheme.subtext;
    ctx.font = '700 18px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '5px';
    ctx.fillText('SNAP TOGETHER PHOTOBOOTH', width / 2, totalHeight - sprocketHeight - 20);

  } else if (config.layout === 'strip') {
    // 1x4 Vertical Photostrip (Standard high quality 1200 x 3800)
    const width = 1200;
    const padding = 70;
    const gap = 45;
    const photoWidth = width - padding * 2;
    const photoHeight = Math.round(photoWidth * 0.72); // 4:3-ish photobooth aspect ratio
    const headerHeight = config.headerText ? 140 : 80;
    const footerHeight = 260;
    const totalHeight = headerHeight + 4 * photoHeight + 3 * gap + footerHeight;

    canvas.width = width;
    canvas.height = totalHeight;

    // Draw Background
    ctx.fillStyle = colorScheme.bg;
    ctx.fillRect(0, 0, width, totalHeight);

    // Optional border accent
    if (colorScheme.border) {
      ctx.strokeStyle = colorScheme.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, width - 40, totalHeight - 40);
    }

    // Header Text
    let currentY = padding;
    if (config.headerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '700 38px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '6px';
      ctx.fillText(config.headerText.toUpperCase(), width / 2, currentY + 45);
      currentY += headerHeight - 30;
    } else {
      currentY += 20;
    }

    // Draw 4 Photos
    images.slice(0, 4).forEach((img, i) => {
      const y = currentY + i * (photoHeight + gap);

      // Photo frame subtle border
      ctx.save();
      ctx.filter = FILTER_CANVAS_MAP[config.filter] || 'none';
      drawImageCover(ctx, img, padding, y, photoWidth, photoHeight, 16);
      ctx.restore();

      // Film frame border
      ctx.strokeStyle = colorScheme.bg === '#ffffff' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(padding, y, photoWidth, photoHeight, 16);
      ctx.stroke();
    });

    // Footer Area
    const footerY = currentY + 4 * photoHeight + 3 * gap + 50;

    // Custom Footer Text
    if (config.footerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '600 36px "Playfair Display", serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '2px';
      ctx.fillText(config.footerText, width / 2, footerY + 30);
    }

    // Date & Time Stamp
    if (config.showDate) {
      const now = new Date();
      const dateStr = now.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      
      ctx.fillStyle = colorScheme.subtext;
      ctx.font = '500 24px "Outfit", monospace';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '3px';
      ctx.fillText(`★ ${dateStr} • ${timeStr} ★`, width / 2, footerY + (config.footerText ? 85 : 45));
    }

    // Cute bottom barcode / studio logo simulation
    ctx.fillStyle = colorScheme.subtext;
    ctx.font = '700 18px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '5px';
    ctx.fillText('SNAP TOGETHER PHOTOBOOTH', width / 2, totalHeight - 45);

  } else {
    // 2x2 Kare Grid Layout (2000 x 2200 px)
    const width = 2000;
    const padding = 80;
    const gap = 50;
    const photoWidth = Math.round((width - padding * 2 - gap) / 2);
    const photoHeight = Math.round(photoWidth * 0.78);
    const headerHeight = config.headerText ? 150 : 80;
    const footerHeight = 220;
    const totalHeight = headerHeight + 2 * photoHeight + gap + footerHeight;

    canvas.width = width;
    canvas.height = totalHeight;

    // Background
    ctx.fillStyle = colorScheme.bg;
    ctx.fillRect(0, 0, width, totalHeight);

    // Optional border accent
    if (colorScheme.border) {
      ctx.strokeStyle = colorScheme.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, width - 40, totalHeight - 40);
    }

    // Header
    let currentY = padding;
    if (config.headerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '700 48px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '8px';
      ctx.fillText(config.headerText.toUpperCase(), width / 2, currentY + 50);
      currentY += headerHeight - 20;
    } else {
      currentY += 20;
    }

    // 2x2 Grid placement
    const gridPositions = [
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 0, row: 1 },
      { col: 1, row: 1 },
    ];

    images.slice(0, 4).forEach((img, i) => {
      const pos = gridPositions[i];
      const x = padding + pos.col * (photoWidth + gap);
      const y = currentY + pos.row * (photoHeight + gap);

      ctx.save();
      ctx.filter = FILTER_CANVAS_MAP[config.filter] || 'none';
      drawImageCover(ctx, img, x, y, photoWidth, photoHeight, 18);
      ctx.restore();

      ctx.strokeStyle = colorScheme.bg === '#ffffff' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, photoWidth, photoHeight, 18);
      ctx.stroke();
    });

    // Footer
    const footerY = currentY + 2 * photoHeight + gap + 50;

    if (config.footerText) {
      ctx.fillStyle = colorScheme.text;
      ctx.font = '600 44px "Playfair Display", serif';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '3px';
      ctx.fillText(config.footerText, width / 2, footerY + 35);
    }

    if (config.showDate) {
      const now = new Date();
      const dateStr = now.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      
      ctx.fillStyle = colorScheme.subtext;
      ctx.font = '500 28px "Outfit", monospace';
      ctx.textAlign = 'center';
      ctx.letterSpacing = '4px';
      ctx.fillText(`★ ${dateStr} • ${timeStr} ★`, width / 2, footerY + (config.footerText ? 95 : 55));
    }

    ctx.fillStyle = colorScheme.subtext;
    ctx.font = '700 20px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '6px';
    ctx.fillText('SNAP TOGETHER PHOTOBOOTH', width / 2, totalHeight - 45);
  }

  // Draw Stickers
  if (config.stickers && config.stickers.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    config.stickers.forEach((sticker) => {
      const x = (sticker.x / 100) * canvas.width;
      const y = (sticker.y / 100) * canvas.height;
      const fontSize = Math.round(sticker.size * (canvas.width / 500));
      ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      
      // Shadow for sticker
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 4;
      ctx.fillText(sticker.emoji, x, y);
    });
    ctx.restore();
  }

  return canvas;
}

/**
 * Downloads a canvas as a PNG image file
 */
export function downloadCanvasImage(canvas: HTMLCanvasElement, filename = 'photobooth.png') {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png', 0.95);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
