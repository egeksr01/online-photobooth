import type { FaceEffectId, FaceEffectOption } from '../types/photobooth';

export interface FaceLandmark {
  x: number;
  y: number;
  z?: number;
}

export const FACE_EFFECTS: FaceEffectOption[] = [
  { id: 'none', label: 'Yok', emoji: '🚫' },
  { id: 'dog', label: 'Köpek', emoji: '🐶' },
  { id: 'rainbow', label: 'Gökkuşağı', emoji: '🌈' },
  { id: 'butterfly', label: 'Kelebek', emoji: '🦋' },
  { id: 'cat', label: 'Kedi', emoji: '🐱' },
  { id: 'hearteyes', label: 'Aşk', emoji: '😍' },
  { id: 'glasses', label: 'Gözlük', emoji: '🕶️' },
  { id: 'crown', label: 'Taç', emoji: '👑' },
  { id: 'devil', label: 'Şeytan', emoji: '😈' },
];

/**
 * Exponentially smooth landmarks to prevent jitter while staying responsive.
 */
export function smoothLandmarks(
  prev: FaceLandmark[][] | null,
  next: FaceLandmark[][],
  alpha = 0.5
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

/**
 * Draws a heart above the index+middle fingertips when a peace/V gesture is detected.
 */
export function drawHandHeart(
  ctx: CanvasRenderingContext2D,
  hands: FaceLandmark[][],
  videoW: number,
  videoH: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  mirror = true,
  timeMs = 0
) {
  if (!hands.length || !videoW || !videoH || !destW || !destH) return;

  // Two-hand heart: draw one heart in the gap between both hands
  if (hands.length >= 2 && hands[0].length >= 21 && hands[1].length >= 21) {
    const map0 = (idx: number) =>
      mapLandmarkToCanvas(hands[0][idx], videoW, videoH, destX, destY, destW, destH, mirror);
    const map1 = (idx: number) =>
      mapLandmarkToCanvas(hands[1][idx], videoW, videoH, destX, destY, destW, destH, mirror);

    const tips = [map0(4), map0(8), map1(4), map1(8)];
    const midX = tips.reduce((s, p) => s + p.x, 0) / tips.length;
    const midY = tips.reduce((s, p) => s + p.y, 0) / tips.length;

    const span = Math.max(
      dist(map0(4), map1(4)),
      dist(map0(8), map1(8)),
      dist(map0(4), map1(8))
    );
    const size = Math.max(destW * 0.18, span * 0.6);

    const pulse = 1 + 0.08 * Math.sin(timeMs * 0.01);
    drawHeartShape(ctx, midX, midY - size * 0.2, size * pulse, '#f43f5e', 0, true);
    return;
  }

  for (const hand of hands) {
    if (hand.length < 21) continue;

    const map = (idx: number) =>
      mapLandmarkToCanvas(hand[idx], videoW, videoH, destX, destY, destW, destH, mirror);

    const thumbTip = map(4);
    const idxTip = map(8);

    const midTip = map(12);
    const midPip = map(10);
    const ringTip = map(16);
    const ringPip = map(14);
    const pinkyTip = map(20);
    const pinkyPip = map(18);

    // Require a full finger-heart gesture: thumb & index tips close,
    // other fingers folded down.
    const tipsClose = dist(thumbTip, idxTip) < destW * 0.25;
    const middleFolded = midTip.y > midPip.y;
    const ringFolded = ringTip.y > ringPip.y;
    const pinkyFolded = pinkyTip.y > pinkyPip.y;
    if (!(tipsClose && middleFolded && ringFolded && pinkyFolded)) return;

    const mid = midpoint(thumbTip, idxTip);
    const d = dist(thumbTip, idxTip);
    const size = Math.max(destW * 0.05, d * 1.2);
    const y = mid.y - size * 0.4;
    const angle = 0;

    const pulse = 1 + 0.08 * Math.sin(timeMs * 0.01);
    drawHeartShape(ctx, mid.x, y, size * pulse, '#f43f5e', angle, true);
  }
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

    const upperInnerLip = map(13);
    const lowerInnerLip = map(14);
    const mouthCenter = midpoint(upperInnerLip, lowerInnerLip);

    const faceWidth = dist(faceLeft, faceRight);
    const faceHeight = dist(forehead, chin);
    const foreheadDist = dist(forehead, eyeCenter);
    const mouthOpenRatio = dist(upperInnerLip, lowerInnerLip) / Math.max(1, faceHeight);

    const cheekA = map(117);
    const cheekB = map(346);
    const leftCheek = cheekA.x <= cheekB.x ? cheekA : cheekB;
    const rightCheek = cheekA.x <= cheekB.x ? cheekB : cheekA;

    if (effectId === 'dog') {
      drawDogEffect(
        ctx,
        eyeCenter,
        noseTip,
        mouthCenter,
        leftCheek,
        rightCheek,
        eyeDist,
        foreheadDist,
        mouthOpenRatio,
        angle,
        timeMs
      );
    } else if (effectId === 'rainbow') {
      drawRainbowEffect(
        ctx,
        leftEye,
        rightEye,
        leftCheek,
        rightCheek,
        mouthCenter,
        eyeDist,
        faceHeight,
        mouthOpenRatio,
        angle,
        timeMs
      );
    } else if (effectId === 'butterfly') {
      drawButterflyEffect(ctx, eyeCenter, leftCheek, rightCheek, eyeDist, foreheadDist, angle, timeMs);
    } else if (effectId === 'cat') {
      drawCatEffect(
        ctx,
        eyeCenter,
        leftEye,
        rightEye,
        noseTip,
        leftCheek,
        rightCheek,
        eyeDist,
        foreheadDist,
        faceWidth,
        angle
      );
    } else if (effectId === 'hearteyes') {
      drawHeartEyesEffect(
        ctx,
        eyeCenter,
        leftEye,
        rightEye,
        leftCheek,
        rightCheek,
        eyeDist,
        foreheadDist,
        angle,
        timeMs
      );
    } else if (effectId === 'glasses') {
      drawSunglasses(ctx, eyeCenter, eyeDist, angle);
    } else if (effectId === 'crown') {
      drawCrownEffect(ctx, eyeCenter, eyeDist, foreheadDist, angle, timeMs);
    } else if (effectId === 'devil') {
      drawDevilEffect(ctx, eyeCenter, leftEye, rightEye, leftCheek, rightCheek, eyeDist, foreheadDist, angle, timeMs);
    }
  }

  ctx.restore();
}

/**
 * Classic Snapchat Doggy Filter: Floppy 3D-shaded ears, glossy puppy nose,
 * and an interactive pink panting tongue when the mouth opens!
 */
function drawDogEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  noseTip: { x: number; y: number },
  mouthCenter: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  mouthOpenRatio: number,
  angle: number,
  timeMs: number
) {
  // 1. Floppy 3D Puppy Ears
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const earY = -foreheadDist * 1.35;
  const earX = eyeDist * 0.92;
  const earW = eyeDist * 0.68;
  const earH = eyeDist * 1.0;

  [-1, 1].forEach((side) => {
    const flop = Math.sin(timeMs * 0.004 + side) * 0.04;
    ctx.save();
    ctx.translate(side * earX, earY);
    ctx.rotate(side * 0.22 + flop);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = eyeDist * 0.14;

    const grad = ctx.createLinearGradient(0, 0, 0, earH);
    grad.addColorStop(0, '#a16207');
    grad.addColorStop(0.55, '#78350f');
    grad.addColorStop(1, '#451a03');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -earH * 0.15);
    ctx.bezierCurveTo(side * earW * 0.85, -earH * 0.1, side * earW * 0.9, earH * 0.95, 0, earH * 0.85);
    ctx.bezierCurveTo(-side * earW * 0.55, earH * 0.75, -side * earW * 0.5, -earH * 0.1, 0, -earH * 0.15);
    ctx.fill();

    // Inner ear warm highlight
    ctx.fillStyle = 'rgba(253, 186, 116, 0.28)';
    ctx.beginPath();
    ctx.ellipse(side * earW * 0.1, earH * 0.38, earW * 0.22, earH * 0.28, side * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
  ctx.restore();

  // Soft warm glow on cheeks
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(251, 146, 60, 0.22)');

  // 2. Interactive Panting Pink Tongue (appears when mouth opens)
  if (mouthOpenRatio > 0.048) {
    const openScale = Math.min(1.25, (mouthOpenRatio - 0.04) * 11);
    const pant = Math.sin(timeMs * 0.015) * eyeDist * 0.04;
    ctx.save();
    ctx.translate(mouthCenter.x, mouthCenter.y);
    ctx.rotate(angle);

    const tw = eyeDist * 0.36;
    const th = eyeDist * 0.56 * openScale + pant;

    const tGrad = ctx.createLinearGradient(0, 0, 0, th);
    tGrad.addColorStop(0, '#f43f5e');
    tGrad.addColorStop(0.5, '#fb7185');
    tGrad.addColorStop(1, '#fda4af');

    ctx.fillStyle = tGrad;
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = eyeDist * 0.08;
    ctx.beginPath();
    ctx.moveTo(-tw / 2, 0);
    ctx.lineTo(-tw / 2, th * 0.6);
    ctx.quadraticCurveTo(0, th * 1.15, tw / 2, th * 0.6);
    ctx.lineTo(tw / 2, 0);
    ctx.closePath();
    ctx.fill();

    // Center tongue crease
    ctx.strokeStyle = 'rgba(190, 18, 60, 0.55)';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.025);
    ctx.beginPath();
    ctx.moveTo(0, th * 0.08);
    ctx.lineTo(0, th * 0.72);
    ctx.stroke();

    ctx.restore();
  }

  // 3. Glossy 3D Puppy Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);

  const nw = eyeDist * 0.44;
  const nh = eyeDist * 0.3;

  const nGrad = ctx.createRadialGradient(-nw * 0.15, -nh * 0.2, nw * 0.05, 0, 0, nw * 0.7);
  nGrad.addColorStop(0, '#57534e');
  nGrad.addColorStop(0.45, '#292524');
  nGrad.addColorStop(1, '#0c0a09');

  ctx.fillStyle = nGrad;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = eyeDist * 0.08;
  ctx.beginPath();
  ctx.moveTo(-nw * 0.48, -nh * 0.25);
  ctx.quadraticCurveTo(0, -nh * 0.65, nw * 0.48, -nh * 0.25);
  ctx.bezierCurveTo(nw * 0.52, nh * 0.35, nw * 0.18, nh * 0.65, 0, nh * 0.65);
  ctx.bezierCurveTo(-nw * 0.18, nh * 0.65, -nw * 0.52, nh * 0.35, -nw * 0.48, -nh * 0.25);
  ctx.fill();

  // Nose specular shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-nw * 0.16, -nh * 0.18, nw * 0.14, nh * 0.11, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Classic Snapchat Rainbow Puke + Rosy Cheeks & Star Sparkles!
 */
function drawRainbowEffect(
  ctx: CanvasRenderingContext2D,
  leftEye: { x: number; y: number },
  rightEye: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  mouthCenter: { x: number; y: number },
  eyeDist: number,
  faceHeight: number,
  mouthOpenRatio: number,
  angle: number,
  timeMs: number
) {
  // Rosy cheeks
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(244, 114, 182, 0.55)');

  // Glowing star highlights near eyes
  [leftEye, rightEye].forEach((eye, i) => {
    const pulse = 0.8 + 0.25 * Math.sin(timeMs * 0.008 + i);
    drawSparkle(ctx, eye.x + (i === 0 ? -eyeDist * 0.38 : eyeDist * 0.38), eye.y - eyeDist * 0.18, eyeDist * 0.18 * pulse, '#fef08a');
  });

  // Rainbow stream from mouth (always shows cute cloud/hint, full vibrant stream when mouth opens!)
  const isOpen = mouthOpenRatio > 0.045;
  const streamLen = isOpen ? faceHeight * 1.15 : faceHeight * 0.28;
  const streamWidth = eyeDist * 0.58;
  const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
  const bandW = streamWidth / colors.length;

  ctx.save();
  ctx.translate(mouthCenter.x, mouthCenter.y);
  ctx.rotate(angle);

  if (isOpen) {
    colors.forEach((col, i) => {
      const bx = -streamWidth / 2 + i * bandW;
      const wave = Math.sin(timeMs * 0.01 + i * 0.6) * eyeDist * 0.03;
      const grad = ctx.createLinearGradient(0, 0, 0, streamLen);
      grad.addColorStop(0, col);
      grad.addColorStop(0.85, col);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.quadraticCurveTo(bx + wave, streamLen * 0.5, bx + wave * 0.5, streamLen);
      ctx.lineTo(bx + bandW + wave * 0.5, streamLen);
      ctx.quadraticCurveTo(bx + bandW + wave, streamLen * 0.5, bx + bandW, 0);
      ctx.closePath();
      ctx.fill();
    });
  }

  // Fluffy clouds at mouth corners
  drawCloud(ctx, -streamWidth * 0.42, eyeDist * 0.04, eyeDist * 0.22);
  drawCloud(ctx, streamWidth * 0.42, eyeDist * 0.04, eyeDist * 0.22);
  if (isOpen) {
    drawCloud(ctx, 0, eyeDist * 0.06, eyeDist * 0.24);
  }

  ctx.restore();
}

function drawCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
  ctx.arc(cx - r * 0.48, cy + r * 0.12, r * 0.48, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.48, cy + r * 0.12, r * 0.48, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Snapchat Butterfly Halo & Golden Glow
 */
function drawButterflyEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number,
  timeMs: number
) {
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(251, 191, 36, 0.35)');

  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const haloY = -foreheadDist * 1.1;
  const butterflies = [
    { x: -eyeDist * 0.95, y: haloY + eyeDist * 0.18, s: 0.32, rot: -0.35, c1: '#f472b6', c2: '#fde047', phase: 0 },
    { x: -eyeDist * 0.48, y: haloY - eyeDist * 0.1, s: 0.38, rot: -0.15, c1: '#38bdf8', c2: '#c084fc', phase: 1.2 },
    { x: 0, y: haloY - eyeDist * 0.22, s: 0.44, rot: 0, c1: '#fbbf24', c2: '#fb7185', phase: 2.4 },
    { x: eyeDist * 0.48, y: haloY - eyeDist * 0.1, s: 0.38, rot: 0.15, c1: '#c084fc', c2: '#38bdf8', phase: 3.6 },
    { x: eyeDist * 0.95, y: haloY + eyeDist * 0.18, s: 0.32, rot: 0.35, c1: '#fde047', c2: '#f472b6', phase: 4.8 },
  ];

  butterflies.forEach((b) => {
    const flutter = 0.55 + 0.45 * Math.sin(timeMs * 0.012 + b.phase);
    const bob = Math.sin(timeMs * 0.004 + b.phase) * eyeDist * 0.05;
    drawButterfly(ctx, b.x, b.y + bob, eyeDist * b.s, b.rot, flutter, b.c1, b.c2);
  });

  // Golden fairy dust sparkles
  for (let i = 0; i < 6; i++) {
    const sx = (i - 2.5) * eyeDist * 0.42;
    const sy = haloY + Math.sin(timeMs * 0.005 + i) * eyeDist * 0.25;
    const sp = 0.6 + 0.4 * Math.cos(timeMs * 0.008 + i);
    drawSparkle(ctx, sx, sy, eyeDist * 0.09 * sp, '#fef08a');
  }

  ctx.restore();
}

function drawButterfly(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
  wingScaleX: number,
  color1: string,
  color2: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.shadowColor = color1;
  ctx.shadowBlur = size * 0.35;

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side * wingScaleX, 1);

    const grad = ctx.createRadialGradient(size * 0.25, -size * 0.15, 0, size * 0.25, 0, size * 0.7);
    grad.addColorStop(0, color2);
    grad.addColorStop(1, color1);
    ctx.fillStyle = grad;

    // Upper wing
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.3, -size * 0.75, size * 0.95, -size * 0.55, size * 0.65, 0);
    ctx.closePath();
    ctx.fill();

    // Lower wing
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.65, size * 0.1, size * 0.55, size * 0.62, 0, size * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  });

  // Body
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.06, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Glam Cat: 3D-shaded ears with tufts, winged eyeliner, pink nose & whiskers
 */
function drawCatEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftEye: { x: number; y: number },
  rightEye: { x: number; y: number },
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
  const earW = eyeDist * 0.66;
  const earH = eyeDist * 0.82;

  [-1, 1].forEach((side) => {
    const cx = side * earOffsetX;
    ctx.save();
    ctx.translate(cx, earBaseY);
    ctx.rotate(side * 0.24);

    ctx.shadowColor = 'rgba(244, 63, 94, 0.35)';
    ctx.shadowBlur = eyeDist * 0.12;

    const earGrad = ctx.createLinearGradient(0, -earH, 0, 0);
    earGrad.addColorStop(0, '#374151');
    earGrad.addColorStop(1, '#111827');

    ctx.fillStyle = earGrad;
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = Math.max(2, eyeDist * 0.035);
    ctx.beginPath();
    ctx.moveTo(-earW / 2, 0);
    ctx.quadraticCurveTo(0, -earH * 1.18, earW / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pink ear
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(-earW * 0.28, -earH * 0.08);
    ctx.quadraticCurveTo(0, -earH * 0.8, earW * 0.28, -earH * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  });
  ctx.restore();

  // 2. Winged Cat Eyeliner
  [
    { pt: leftEye, dir: -1 },
    { pt: rightEye, dir: 1 },
  ].forEach(({ pt, dir }) => {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = Math.max(2, eyeDist * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-dir * eyeDist * 0.14, -eyeDist * 0.06);
    ctx.quadraticCurveTo(dir * eyeDist * 0.1, -eyeDist * 0.12, dir * eyeDist * 0.28, -eyeDist * 0.16);
    ctx.stroke();
    ctx.restore();
  });

  // 3. Cute 3D Pink Cat Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);
  const nw = eyeDist * 0.28;
  const nh = eyeDist * 0.19;
  const nGrad = ctx.createRadialGradient(0, -nh * 0.1, 0, 0, 0, nw * 0.6);
  nGrad.addColorStop(0, '#fda4af');
  nGrad.addColorStop(1, '#e11d48');
  ctx.fillStyle = nGrad;
  ctx.beginPath();
  ctx.moveTo(-nw / 2, -nh * 0.3);
  ctx.quadraticCurveTo(0, -nh * 0.6, nw / 2, -nh * 0.3);
  ctx.quadraticCurveTo(0, nh * 0.95, -nw / 2, -nh * 0.3);
  ctx.fill();
  ctx.restore();

  // 4. Whiskers
  [
    { pt: leftCheek, dir: -1 },
    { pt: rightCheek, dir: 1 },
  ].forEach(({ pt, dir }) => {
    ctx.save();
    ctx.translate(pt.x, pt.y + eyeDist * 0.14);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1.8, eyeDist * 0.028);
    ctx.lineCap = 'round';
    const len = faceWidth * 0.28;
    [-0.22, 0, 0.22].forEach((tilt, idx) => {
      ctx.beginPath();
      ctx.moveTo(dir * eyeDist * 0.05, (idx - 1) * eyeDist * 0.09);
      ctx.lineTo(dir * (eyeDist * 0.05 + len), (idx - 1) * eyeDist * 0.09 + tilt * len * 0.6);
      ctx.stroke();
    });
    ctx.restore();
  });
}

/**
 * Heart Eyes + Floating Love Halo
 */
function drawHeartEyesEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftEye: { x: number; y: number },
  rightEye: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number,
  timeMs: number
) {
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(244, 63, 94, 0.42)');

  const pulse = 1 + 0.08 * Math.sin(timeMs * 0.009);
  [leftEye, rightEye].forEach((eye) => {
    drawHeartShape(ctx, eye.x, eye.y, eyeDist * 0.72 * pulse, '#f43f5e', angle, true);
  });

  // Floating mini hearts above head
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);
  const haloY = -foreheadDist * 1.12;
  for (let i = 0; i < 5; i++) {
    const t = (i / 4) * 2 - 1;
    const bob = Math.sin(timeMs * 0.005 + i * 1.4) * eyeDist * 0.06;
    const hx = t * eyeDist * 0.85;
    const hy = haloY - Math.cos(t * 1.1) * eyeDist * 0.2 + bob;
    drawHeartShape(ctx, hx, hy, eyeDist * (i === 2 ? 0.26 : 0.19), i % 2 === 0 ? '#fb7185' : '#ec4899', 0, false);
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

  const lensW = eyeDist * 0.86;
  const lensH = eyeDist * 0.54;
  const bridgeW = eyeDist * 0.18;
  const leftX = -bridgeW / 2 - lensW;
  const rightX = bridgeW / 2;
  const topY = -lensH * 0.45;

  ctx.shadowColor = 'rgba(236, 72, 153, 0.45)';
  ctx.shadowBlur = eyeDist * 0.16;

  // Frame temples
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = Math.max(3, eyeDist * 0.065);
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

  [leftX, rightX].forEach((lx) => {
    const grad = ctx.createLinearGradient(lx, topY, lx + lensW, topY + lensH);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.5, '#09090b');
    grad.addColorStop(1, '#831843');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = Math.max(2, eyeDist * 0.045);

    ctx.beginPath();
    ctx.roundRect(lx, topY, lensW, lensH, [
      eyeDist * 0.1,
      eyeDist * 0.1,
      eyeDist * 0.26,
      eyeDist * 0.26,
    ]);
    ctx.fill();
    ctx.stroke();

    // Glossy reflection stripe
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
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

function drawCrownEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const cw = eyeDist * 1.9;
  const ch = eyeDist * 1.25;
  const baseY = -foreheadDist * 0.95;
  const bandH = eyeDist * 0.18;

  ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
  ctx.shadowBlur = eyeDist * 0.2;

  // Base golden band
  const bandGrad = ctx.createLinearGradient(-cw / 2, baseY, cw / 2, baseY + bandH);
  bandGrad.addColorStop(0, '#fde68a');
  bandGrad.addColorStop(0.5, '#f59e0b');
  bandGrad.addColorStop(1, '#fde68a');
  ctx.fillStyle = bandGrad;
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = Math.max(2, eyeDist * 0.04);
  ctx.beginPath();
  ctx.roundRect(-cw / 2, baseY, cw, bandH, eyeDist * 0.06);
  ctx.fill();
  ctx.stroke();

  // Arches rising from base to central peak
  const archCount = 5;
  const peakY = baseY - ch;
  for (let i = 0; i < archCount; i++) {
    const t = (i / (archCount - 1)) * 2 - 1; // -1..1
    const baseX = t * (cw / 2 - eyeDist * 0.12);
    const archPeakY = baseY - ch * (0.55 + 0.45 * (1 - Math.abs(t)));
    const topX = t * (cw * 0.18);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(2.5, eyeDist * 0.05);
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX * 0.35, archPeakY - eyeDist * 0.25, topX, peakY + eyeDist * 0.15);
    ctx.stroke();

    // Jewels on each arch
    ctx.fillStyle = i === 2 ? '#f43f5e' : (i % 2 === 0 ? '#38bdf8' : '#a855f7');
    ctx.beginPath();
    ctx.arc(topX, peakY + eyeDist * 0.15, eyeDist * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central cross (orb + cross)
  const crossX = 0;
  const crossY = peakY - eyeDist * 0.12;
  ctx.fillStyle = '#fef9c3';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = eyeDist * 0.25;
  ctx.beginPath();
  ctx.arc(crossX, crossY, eyeDist * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = Math.max(3, eyeDist * 0.06);
  ctx.beginPath();
  ctx.moveTo(crossX, crossY - eyeDist * 0.32);
  ctx.lineTo(crossX, crossY + eyeDist * 0.32);
  ctx.moveTo(crossX - eyeDist * 0.22, crossY);
  ctx.lineTo(crossX + eyeDist * 0.22, crossY);
  ctx.stroke();

  // Side fleur-de-lis tips
  [-1, 1].forEach((side) => {
    const tx = side * (cw / 2 - eyeDist * 0.12);
    const ty = baseY - ch * 0.72;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(tx, ty, eyeDist * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.03);
    ctx.beginPath();
    ctx.moveTo(tx, ty - eyeDist * 0.18);
    ctx.lineTo(tx, ty + eyeDist * 0.18);
    ctx.stroke();
  });

  const glint = 0.7 + 0.3 * Math.sin(timeMs * 0.008);
  drawSparkle(ctx, 0, peakY - eyeDist * 0.5, eyeDist * 0.2 * glint, '#fef9c3');

  ctx.restore();
}

function drawDevilEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftEye: { x: number; y: number },
  rightEye: { x: number; y: number },
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const hornBaseY = -foreheadDist * 0.85;
  const hornOffsetX = eyeDist * 0.6;
  const hornH = eyeDist * 0.78;
  const hornW = eyeDist * 0.36;

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(side * hornOffsetX, hornBaseY);

    ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
    ctx.shadowBlur = eyeDist * 0.16;

    const grad = ctx.createLinearGradient(0, -hornH, 0, 0);
    grad.addColorStop(0, '#f87171');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(1, '#7f1d1d');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.03);

    ctx.beginPath();
    ctx.moveTo(-side * hornW * 0.4, 0);
    ctx.quadraticCurveTo(side * hornW * 0.85, -hornH * 0.45, side * hornW * 0.35, -hornH);
    ctx.quadraticCurveTo(side * hornW * 0.15, -hornH * 0.4, side * hornW * 0.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  });

  // Subtle floating fire embers
  for (let i = 0; i < 4; i++) {
    const ex = (i - 1.5) * eyeDist * 0.7;
    const ey = hornBaseY - hornH * 0.4 - ((timeMs * 0.04 + i * 25) % (eyeDist * 0.5));
    ctx.fillStyle = 'rgba(251, 146, 60, 0.75)';
    ctx.beginPath();
    ctx.arc(ex, ey, eyeDist * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Smoky red eye glow
  [leftEye, rightEye].forEach((eye) => {
    const grad = ctx.createRadialGradient(eye.x, eye.y, 0, eye.x, eye.y, eyeDist * 0.25);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, eyeDist * 0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(220, 38, 38, 0.3)');
}

function drawSoftCheeks(
  ctx: CanvasRenderingContext2D,
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  eyeDist: number,
  color: string
) {
  [leftCheek, rightCheek].forEach((cheek) => {
    const r = eyeDist * 0.36;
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
  angle: number,
  glossy = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  if (glossy) {
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.35;
  }
  ctx.beginPath();
  const s = size * 0.5;
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.3, -s * 0.1, 0, s * 0.85);
  ctx.fill();

  if (glossy) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.42, -s * 0.38, s * 0.18, s * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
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
