import type { FaceEffectId, FaceEffectOption } from '../types/photobooth';

export interface FaceLandmark {
  x: number;
  y: number;
  z?: number;
}

export const FACE_EFFECTS: FaceEffectOption[] = [
  { id: 'none', label: 'Yok', emoji: '🚫' },
  { id: 'cat', label: 'Kedi', emoji: '🐱' },
  { id: 'bunny', label: 'Tavşan', emoji: '🐰' },
  { id: 'glasses', label: 'Gözlük', emoji: '🕶️' },
  { id: 'crown', label: 'Taç', emoji: '👑' },
  { id: 'hearts', label: 'Kalp', emoji: '💕' },
  { id: 'devil', label: 'Şeytan', emoji: '😈' },
  { id: 'blush', label: 'Allık', emoji: '🌸' },
];

/**
 * Exponentially smooth landmarks to prevent jitter while staying responsive.
 */
export function smoothLandmarks(
  prev: FaceLandmark[][] | null,
  next: FaceLandmark[][],
  alpha = 0.45
): FaceLandmark[][] {
  if (!prev || prev.length !== next.length) {
    return next.map((face) => face.map((pt) => ({ ...pt })));
  }

  return next.map((face, fIdx) => {
    const prevFace = prev[fIdx];
    if (!prevFace || prevFace.length !== face.length) {
      return face.map((pt) => ({ ...pt }));
    }
    return face.map((pt, i) => ({
      x: prevFace[i].x + (pt.x - prevFace[i].x) * alpha,
      y: prevFace[i].y + (pt.y - prevFace[i].y) * alpha,
      z:
        pt.z !== undefined && prevFace[i].z !== undefined
          ? prevFace[i].z! + (pt.z - prevFace[i].z!) * alpha
          : pt.z,
    }));
  });
}

/**
 * Maps a normalized [0..1] MediaPipe landmark from (videoW x videoH)
 * into a destination rectangle (destX, destY, destW, destH) using the exact
 * same `object-cover` crop math as <video className="object-cover" /> and captureFrame().
 */
export function mapLandmarkToCanvas(
  lm: FaceLandmark,
  videoW: number,
  videoH: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  mirror = true
): { x: number; y: number } {
  const vRatio = videoW / videoH;
  const targetRatio = destW / destH;

  let sWidth = videoW;
  let sHeight = videoH;
  let sx = 0;
  let sy = 0;

  if (vRatio > targetRatio) {
    sWidth = videoH * targetRatio;
    sx = (videoW - sWidth) / 2;
  } else {
    sHeight = videoW / targetRatio;
    sy = (videoH - sHeight) / 2;
  }

  const px = lm.x * videoW;
  const py = lm.y * videoH;

  const relX = (px - sx) / sWidth;
  const relY = (py - sy) / sHeight;

  const finalRelX = mirror ? 1 - relX : relX;

  return {
    x: destX + finalRelX * destW,
    y: destY + relY * destH,
  };
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Draws a selected Snapchat-like AR effect anchored to tracked facial landmarks.
 */
export function drawFaceEffects(
  ctx: CanvasRenderingContext2D,
  faces: FaceLandmark[][],
  effectId: FaceEffectId,
  videoW: number,
  videoH: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  mirror = true,
  timeMs = 0
) {
  if (effectId === 'none' || !faces.length || !videoW || !videoH || !destW || !destH) {
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(destX, destY, destW, destH);
  ctx.clip();

  for (const lm of faces) {
    if (lm.length < 468) continue;

    const map = (idx: number) =>
      mapLandmarkToCanvas(lm[idx], videoW, videoH, destX, destY, destW, destH, mirror);

    // Key facial anchor points
    const eyeA = midpoint(map(33), map(133));
    const eyeB = midpoint(map(362), map(263));
    // Ensure leftEye is always the visually-left eye on canvas
    const leftEye = eyeA.x <= eyeB.x ? eyeA : eyeB;
    const rightEye = eyeA.x <= eyeB.x ? eyeB : eyeA;

    const eyeCenter = midpoint(leftEye, rightEye);
    const eyeDist = dist(leftEye, rightEye);
    const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

    const forehead = map(10);
    const chin = map(152);
    const noseTip = map(1);
    const faceLeft = map(234);
    const faceRight = map(454);

    const faceWidth = dist(faceLeft, faceRight);
    const faceHeight = dist(forehead, chin);
    const foreheadDist = dist(forehead, eyeCenter);

    // Cheek anchors (visually left & right)
    const cheekA = map(117);
    const cheekB = map(346);
    const leftCheek = cheekA.x <= cheekB.x ? cheekA : cheekB;
    const rightCheek = cheekA.x <= cheekB.x ? cheekB : cheekA;

    // Head-local coordinate space centered at eyeCenter, rotated with head tilt
    if (effectId === 'glasses') {
      drawSunglasses(ctx, eyeCenter, eyeDist, angle);
    } else if (effectId === 'cat') {
      drawCatEffect(ctx, eyeCenter, noseTip, leftCheek, rightCheek, eyeDist, foreheadDist, faceWidth, angle);
    } else if (effectId === 'bunny') {
      drawBunnyEffect(ctx, eyeCenter, noseTip, leftCheek, rightCheek, eyeDist, foreheadDist, angle);
    } else if (effectId === 'crown') {
      drawCrownEffect(ctx, eyeCenter, eyeDist, foreheadDist, angle);
    } else if (effectId === 'hearts') {
      drawHeartsEffect(ctx, eyeCenter, leftCheek, rightCheek, eyeDist, foreheadDist, faceHeight, angle, timeMs);
    } else if (effectId === 'devil') {
      drawDevilEffect(ctx, eyeCenter, leftCheek, rightCheek, eyeDist, foreheadDist, angle);
    } else if (effectId === 'blush') {
      drawBlushEffect(ctx, eyeCenter, leftCheek, rightCheek, eyeDist, angle, timeMs);
    }
  }

  ctx.restore();
}

function drawSunglasses(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  eyeDist: number,
  angle: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const lensW = eyeDist * 0.85;
  const lensH = eyeDist * 0.54;
  const bridgeW = eyeDist * 0.18;
  const leftX = -bridgeW / 2 - lensW;
  const rightX = bridgeW / 2;
  const topY = -lensH * 0.45;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = eyeDist * 0.12;
  ctx.shadowOffsetY = eyeDist * 0.06;

  // Frame temples (arms)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = Math.max(3, eyeDist * 0.07);
  ctx.beginPath();
  ctx.moveTo(leftX, topY + lensH * 0.2);
  ctx.lineTo(leftX - eyeDist * 0.28, topY + lensH * 0.1);
  ctx.moveTo(rightX + lensW, topY + lensH * 0.2);
  ctx.lineTo(rightX + lensW + eyeDist * 0.28, topY + lensH * 0.1);
  ctx.stroke();

  // Bridge
  ctx.beginPath();
  ctx.moveTo(-bridgeW / 2 - 2, topY + lensH * 0.22);
  ctx.quadraticCurveTo(0, topY + lensH * 0.05, bridgeW / 2 + 2, topY + lensH * 0.22);
  ctx.stroke();

  // Draw both lenses
  [leftX, rightX].forEach((lx) => {
    const grad = ctx.createLinearGradient(lx, topY, lx + lensW, topY + lensH);
    grad.addColorStop(0, '#1f2937');
    grad.addColorStop(0.5, '#09090b');
    grad.addColorStop(1, '#18181b');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = Math.max(2, eyeDist * 0.045);

    ctx.beginPath();
    ctx.roundRect(lx, topY, lensW, lensH, [
      eyeDist * 0.1,
      eyeDist * 0.1,
      eyeDist * 0.24,
      eyeDist * 0.24,
    ]);
    ctx.fill();
    ctx.stroke();

    // Glossy reflection stripe
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(lx + lensW * 0.15, topY);
    ctx.lineTo(lx + lensW * 0.42, topY);
    ctx.lineTo(lx + lensW * 0.18, topY + lensH);
    ctx.lineTo(lx - lensW * 0.05, topY + lensH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  ctx.restore();
}

function drawCatEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  noseTip: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  faceWidth: number,
  angle: number
) {
  // 1. Cat Ears above forehead
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const earBaseY = -foreheadDist * 0.88;
  const earOffsetX = eyeDist * 0.72;
  const earW = eyeDist * 0.65;
  const earH = eyeDist * 0.78;

  [-1, 1].forEach((side) => {
    const cx = side * earOffsetX;
    ctx.save();
    ctx.translate(cx, earBaseY);
    ctx.rotate(side * 0.22);

    // Outer ear
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = Math.max(2, eyeDist * 0.035);
    ctx.beginPath();
    ctx.moveTo(-earW / 2, 0);
    ctx.quadraticCurveTo(0, -earH * 1.15, earW / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pink ear
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(-earW * 0.28, -earH * 0.08);
    ctx.quadraticCurveTo(0, -earH * 0.78, earW * 0.28, -earH * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  });
  ctx.restore();

  // 2. Cute Pink Cat Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);
  const nw = eyeDist * 0.26;
  const nh = eyeDist * 0.18;
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.moveTo(-nw / 2, -nh * 0.3);
  ctx.quadraticCurveTo(0, -nh * 0.6, nw / 2, -nh * 0.3);
  ctx.quadraticCurveTo(0, nh * 0.9, -nw / 2, -nh * 0.3);
  ctx.fill();
  ctx.restore();

  // 3. Whiskers on cheeks
  [
    { pt: leftCheek, dir: -1 },
    { pt: rightCheek, dir: 1 },
  ].forEach(({ pt, dir }) => {
    ctx.save();
    ctx.translate(pt.x, pt.y + eyeDist * 0.15);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = Math.max(1.8, eyeDist * 0.03);
    ctx.lineCap = 'round';
    const len = faceWidth * 0.26;
    [-0.2, 0, 0.2].forEach((tilt, idx) => {
      ctx.beginPath();
      ctx.moveTo(dir * eyeDist * 0.05, (idx - 1) * eyeDist * 0.09);
      ctx.lineTo(dir * (eyeDist * 0.05 + len), (idx - 1) * eyeDist * 0.09 + tilt * len * 0.6);
      ctx.stroke();
    });
    ctx.restore();
  });
}

function drawBunnyEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  noseTip: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number
) {
  // 1. Tall Bunny Ears
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const earBaseY = -foreheadDist * 0.92;
  const earOffsetX = eyeDist * 0.48;
  const earW = eyeDist * 0.42;
  const earH = eyeDist * 1.45;

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(side * earOffsetX, earBaseY);
    ctx.rotate(side * 0.14);

    // Outer white ear
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = Math.max(2, eyeDist * 0.04);
    ctx.beginPath();
    ctx.ellipse(0, -earH / 2, earW / 2, earH / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner pink ear
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.ellipse(0, -earH * 0.48, earW * 0.26, earH * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
  ctx.restore();

  // 2. Soft Pink Blush on Cheeks
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(244, 114, 182, 0.45)');

  // 3. Cute Bunny Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.ellipse(0, 0, eyeDist * 0.12, eyeDist * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrownEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const cw = eyeDist * 1.45;
  const ch = eyeDist * 0.85;
  const baseY = -foreheadDist * 1.02;

  ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
  ctx.shadowBlur = eyeDist * 0.18;

  const grad = ctx.createLinearGradient(-cw / 2, baseY - ch, cw / 2, baseY);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#fbbf24');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = Math.max(2, eyeDist * 0.035);

  ctx.beginPath();
  ctx.moveTo(-cw / 2, baseY);
  ctx.lineTo(-cw * 0.56, baseY - ch * 0.72);
  ctx.lineTo(-cw * 0.24, baseY - ch * 0.38);
  ctx.lineTo(0, baseY - ch);
  ctx.lineTo(cw * 0.24, baseY - ch * 0.38);
  ctx.lineTo(cw * 0.56, baseY - ch * 0.72);
  ctx.lineTo(cw / 2, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crown jewels
  const jewels = [
    { x: -cw * 0.28, y: baseY - ch * 0.2, color: '#f43f5e' },
    { x: 0, y: baseY - ch * 0.32, color: '#38bdf8' },
    { x: cw * 0.28, y: baseY - ch * 0.2, color: '#f43f5e' },
  ];
  jewels.forEach((j) => {
    ctx.fillStyle = j.color;
    ctx.beginPath();
    ctx.arc(j.x, j.y, eyeDist * 0.065, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawHeartsEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  _faceHeight: number,
  angle: number,
  timeMs: number
) {
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(244, 63, 94, 0.4)');

  // Cheek mini hearts
  [leftCheek, rightCheek].forEach((cheek) => {
    drawHeartShape(ctx, cheek.x, cheek.y + eyeDist * 0.1, eyeDist * 0.16, '#fb7185', angle);
  });

  // Floating heart halo above head
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const haloY = -foreheadDist * 1.15;
  const count = 5;
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * 2 - 1; // -1 to 1
    const bob = Math.sin(timeMs * 0.004 + i * 1.3) * eyeDist * 0.06;
    const hx = t * eyeDist * 0.85;
    const hy = haloY - Math.cos(t * 1.1) * eyeDist * 0.22 + bob;
    const size = eyeDist * (i === 2 ? 0.26 : 0.19);
    drawHeartShape(ctx, hx, hy, size, i % 2 === 0 ? '#f43f5e' : '#ec4899', 0);
  }
  ctx.restore();
}

function drawDevilEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const hornBaseY = -foreheadDist * 0.85;
  const hornOffsetX = eyeDist * 0.6;
  const hornH = eyeDist * 0.72;
  const hornW = eyeDist * 0.34;

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(side * hornOffsetX, hornBaseY);

    const grad = ctx.createLinearGradient(0, -hornH, 0, 0);
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(1, '#7f1d1d');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.03);

    ctx.beginPath();
    ctx.moveTo(-side * hornW * 0.4, 0);
    ctx.quadraticCurveTo(side * hornW * 0.8, -hornH * 0.45, side * hornW * 0.35, -hornH);
    ctx.quadraticCurveTo(side * hornW * 0.15, -hornH * 0.4, side * hornW * 0.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  });

  ctx.restore();
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(239, 68, 68, 0.32)');
}

function drawBlushEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  angle: number,
  timeMs: number
) {
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(251, 113, 133, 0.5)');

  // Anime cheek diagonal highlight lines
  [leftCheek, rightCheek].forEach((cheek) => {
    ctx.save();
    ctx.translate(cheek.x, cheek.y + eyeDist * 0.1);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.025);
    ctx.lineCap = 'round';
    [-1, 0, 1].forEach((offset) => {
      const ox = offset * eyeDist * 0.08;
      ctx.beginPath();
      ctx.moveTo(ox - eyeDist * 0.03, eyeDist * 0.05);
      ctx.lineTo(ox + eyeDist * 0.03, -eyeDist * 0.05);
      ctx.stroke();
    });
    ctx.restore();
  });

  // Twinkling sparkles around face
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);
  const pulse = 0.75 + 0.25 * Math.sin(timeMs * 0.006);
  const spots = [
    { x: -eyeDist * 1.15, y: -eyeDist * 0.65, s: 0.18 },
    { x: eyeDist * 1.18, y: -eyeDist * 0.55, s: 0.15 },
    { x: eyeDist * 0.95, y: eyeDist * 0.65, s: 0.14 },
    { x: -eyeDist * 0.95, y: eyeDist * 0.7, s: 0.16 },
  ];
  spots.forEach((sp, i) => {
    const p = i % 2 === 0 ? pulse : 1.5 - pulse;
    drawSparkle(ctx, sp.x, sp.y, eyeDist * sp.s * p, '#fde047');
  });
  ctx.restore();
}

function drawSoftCheeks(
  ctx: CanvasRenderingContext2D,
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  color: string
) {
  [leftCheek, rightCheek].forEach((cheek) => {
    const r = eyeDist * 0.34;
    const cy = cheek.y + eyeDist * 0.12;
    const grad = ctx.createRadialGradient(cheek.x, cy, 0, cheek.x, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cheek.x, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  angle: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = size * 0.5;
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.3, -s * 0.1, 0, s * 0.85);
  ctx.fill();
  ctx.restore();
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
    const b = a + Math.PI / 4;
    ctx.lineTo(Math.cos(b) * size * 0.25, Math.sin(b) * size * 0.25);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
