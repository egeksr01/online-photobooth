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
    const mouthLeft = map(61);
    const mouthRight = map(291);
    const mouthCenter = midpoint(upperInnerLip, lowerInnerLip);
    const mouthWidth = dist(mouthLeft, mouthRight);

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
        eyeDist,
        foreheadDist,
        mouthOpenRatio,
        angle,
        timeMs
      );
    } else if (effectId === 'rainbow') {
      drawRainbowEffect(
        ctx,
        leftCheek,
        rightCheek,
        upperInnerLip,
        mouthWidth,
        eyeDist,
        faceHeight,
        mouthOpenRatio,
        angle,
        timeMs
      );
    } else if (effectId === 'butterfly') {
      drawButterflyEffect(ctx, map, eyeDist, angle);
    } else if (effectId === 'cat') {
      drawCatEffect(
        ctx,
        eyeCenter,
        leftEye,
        rightEye,
        forehead,
        chin,
        eyeDist,
        faceWidth,
        faceHeight,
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
      drawSunglasses(ctx, eyeCenter, faceWidth, eyeDist, angle);
    } else if (effectId === 'crown') {
      drawCrownEffect(ctx, eyeCenter, eyeDist, foreheadDist, angle, timeMs);
    } else if (effectId === 'devil') {
      drawDevilEffect(ctx, eyeCenter, eyeDist, foreheadDist, angle);
    }
  }

  ctx.restore();
}

/**
 * Iconic Original Snapchat Dog Filter (matches reference image):
 * Floppy furry brown ears with pink inner triangles, brown muzzle + glossy nose,
 * and wide textured pink-red tongue with center crease when mouth opens.
 */
function drawDogEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  noseTip: { x: number; y: number },
  mouthCenter: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  mouthOpenRatio: number,
  angle: number,
  timeMs: number
) {
  // 1. Floppy Fur-Shaded Brown Puppy Ears with Pink Inner Triangle
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const earY = -foreheadDist * 1.15;
  const earX = eyeDist * 0.88;
  const earW = eyeDist * 0.72;
  const earH = eyeDist * 0.78;

  [-1, 1].forEach((side) => {
    const flop = Math.sin(timeMs * 0.004 + side) * 0.03;
    ctx.save();
    ctx.translate(side * earX, earY);
    ctx.rotate(side * 0.14 + flop);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = eyeDist * 0.12;

    // Pink inner ear triangle (visible on the inner side of the fold)
    const innerGrad = ctx.createLinearGradient(0, -earH * 0.4, 0, earH * 0.5);
    innerGrad.addColorStop(0, '#f3c6c6');
    innerGrad.addColorStop(1, '#d18a8a');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(-side * earW * 0.05, -earH * 0.42);
    ctx.quadraticCurveTo(-side * earW * 0.42, earH * 0.1, -side * earW * 0.36, earH * 0.48);
    ctx.quadraticCurveTo(-side * earW * 0.05, earH * 0.32, side * earW * 0.15, earH * 0.15);
    ctx.closePath();
    ctx.fill();

    // Folded furry brown outer ear flap
    const earGrad = ctx.createRadialGradient(
      side * earW * 0.12,
      -earH * 0.1,
      earW * 0.05,
      side * earW * 0.15,
      earH * 0.1,
      earW * 0.9
    );
    earGrad.addColorStop(0, '#9a6230');
    earGrad.addColorStop(0.55, '#6b3e17');
    earGrad.addColorStop(1, '#46250b');

    ctx.fillStyle = earGrad;
    ctx.beginPath();
    ctx.moveTo(-side * earW * 0.12, -earH * 0.44);
    ctx.bezierCurveTo(
      side * earW * 0.25,
      -earH * 0.58,
      side * earW * 0.78,
      -earH * 0.18,
      side * earW * 0.64,
      earH * 0.36
    );
    ctx.bezierCurveTo(
      side * earW * 0.5,
      earH * 0.72,
      side * earW * 0.06,
      earH * 0.62,
      -side * earW * 0.04,
      earH * 0.32
    );
    ctx.bezierCurveTo(
      -side * earW * 0.1,
      earH * 0.05,
      -side * earW * 0.26,
      -earH * 0.26,
      -side * earW * 0.12,
      -earH * 0.44
    );
    ctx.closePath();
    ctx.fill();

    // Soft highlight along upper fold crease
    ctx.strokeStyle = 'rgba(224, 172, 114, 0.45)';
    ctx.lineWidth = Math.max(2, eyeDist * 0.045);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-side * earW * 0.08, -earH * 0.38);
    ctx.quadraticCurveTo(side * earW * 0.18, -earH * 0.32, side * earW * 0.36, earH * 0.02);
    ctx.stroke();

    ctx.restore();
  });
  ctx.restore();

  // 2. Wide Textured Pink-Red Dog Tongue (appears when mouth opens)
  if (mouthOpenRatio > 0.045) {
    const openScale = Math.min(1.22, (mouthOpenRatio - 0.038) * 10);
    const pant = Math.sin(timeMs * 0.016) * eyeDist * 0.035;
    ctx.save();
    ctx.translate(mouthCenter.x, mouthCenter.y);
    ctx.rotate(angle);

    const topW = eyeDist * 0.42;
    const botW = eyeDist * 0.86;
    const th = eyeDist * 0.82 * openScale + pant;

    const tGrad = ctx.createRadialGradient(0, th * 0.38, topW * 0.1, 0, th * 0.55, botW * 0.75);
    tGrad.addColorStop(0, '#f2a2a8');
    tGrad.addColorStop(0.45, '#d66872');
    tGrad.addColorStop(0.85, '#a83640');
    tGrad.addColorStop(1, '#7a1f28');

    ctx.fillStyle = tGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = eyeDist * 0.1;
    ctx.beginPath();
    ctx.moveTo(-topW / 2, -eyeDist * 0.02);
    ctx.bezierCurveTo(-topW * 0.65, th * 0.3, -botW * 0.56, th * 0.78, -botW * 0.25, th * 0.96);
    ctx.quadraticCurveTo(0, th * 1.06, botW * 0.25, th * 0.96);
    ctx.bezierCurveTo(botW * 0.56, th * 0.78, topW * 0.65, th * 0.3, topW / 2, -eyeDist * 0.02);
    ctx.closePath();
    ctx.fill();

    // Deep vertical center tongue groove
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(105, 22, 30, 0.65)';
    ctx.lineWidth = Math.max(2, eyeDist * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, th * 0.04);
    ctx.lineTo(0, th * 0.88);
    ctx.stroke();

    // Wet specular highlights on both tongue lobes
    ctx.fillStyle = 'rgba(255, 235, 238, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-botW * 0.16, th * 0.42, botW * 0.1, th * 0.18, 0.15, 0, Math.PI * 2);
    ctx.ellipse(botW * 0.16, th * 0.42, botW * 0.1, th * 0.18, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 3. Furry Brown Snout Patch + Glossy Sculpted Puppy Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);

  const mw = eyeDist * 0.78;
  const mh = eyeDist * 0.44;

  // Furry snout cushion
  const mGrad = ctx.createRadialGradient(0, mh * 0.05, mw * 0.08, 0, mh * 0.1, mw * 0.56);
  mGrad.addColorStop(0, '#c89b6e');
  mGrad.addColorStop(0.55, '#9d6839');
  mGrad.addColorStop(1, '#683d19');

  ctx.fillStyle = mGrad;
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = eyeDist * 0.08;
  ctx.beginPath();
  ctx.moveTo(-mw * 0.48, mh * 0.16);
  ctx.bezierCurveTo(-mw * 0.52, -mh * 0.42, mw * 0.52, -mh * 0.42, mw * 0.48, mh * 0.16);
  ctx.bezierCurveTo(mw * 0.45, mh * 0.56, mw * 0.12, mh * 0.52, 0, mh * 0.28);
  ctx.bezierCurveTo(-mw * 0.12, mh * 0.52, -mw * 0.45, mh * 0.56, -mw * 0.48, mh * 0.16);
  ctx.closePath();
  ctx.fill();

  // Tiny whisker dots on snout
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(54, 28, 10, 0.65)';
  [-1, 1].forEach((side) => {
    [
      { x: 0.24, y: 0.16 },
      { x: 0.34, y: 0.12 },
      { x: 0.29, y: 0.26 },
      { x: 0.38, y: 0.24 },
    ].forEach((dot) => {
      ctx.beginPath();
      ctx.arc(side * mw * dot.x, mh * dot.y, Math.max(1.2, eyeDist * 0.015), 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // Glossy dark brown puppy nose
  const nw = eyeDist * 0.42;
  const nh = eyeDist * 0.3;
  const nGrad = ctx.createRadialGradient(-nw * 0.1, -nh * 0.22, nw * 0.04, 0, 0, nw * 0.65);
  nGrad.addColorStop(0, '#786258');
  nGrad.addColorStop(0.42, '#3b2820');
  nGrad.addColorStop(1, '#140c09');

  ctx.fillStyle = nGrad;
  ctx.beginPath();
  ctx.moveTo(-nw * 0.46, -nh * 0.26);
  ctx.quadraticCurveTo(0, -nh * 0.62, nw * 0.46, -nh * 0.26);
  ctx.bezierCurveTo(nw * 0.5, nh * 0.28, nw * 0.16, nh * 0.58, 0, nh * 0.58);
  ctx.bezierCurveTo(-nw * 0.16, nh * 0.58, -nw * 0.5, nh * 0.28, -nw * 0.46, -nh * 0.26);
  ctx.fill();

  // Nostrils
  ctx.fillStyle = '#090504';
  ctx.beginPath();
  ctx.ellipse(-nw * 0.18, nh * 0.08, nw * 0.09, nh * 0.13, 0.35, 0, Math.PI * 2);
  ctx.ellipse(nw * 0.18, nh * 0.08, nw * 0.09, nh * 0.13, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Nose specular shine
  ctx.fillStyle = 'rgba(255, 245, 240, 0.6)';
  ctx.beginPath();
  ctx.ellipse(0, -nh * 0.24, nw * 0.2, nh * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Iconic Original Snapchat Rainbow Puke (matches reference image):
 * Rosy cheeks + glossy sparkling 6-color rainbow pouring straight from the open mouth.
 */
function drawRainbowEffect(
  ctx: CanvasRenderingContext2D,
  leftCheek: { x: number; y: number },
  rightCheek: { x: number; y: number },
  upperInnerLip: { x: number; y: number },
  mouthWidth: number,
  eyeDist: number,
  faceHeight: number,
  mouthOpenRatio: number,
  angle: number,
  timeMs: number
) {
  // Soft rosy cheeks
  drawSoftCheeks(ctx, leftCheek, rightCheek, eyeDist, 'rgba(244, 114, 130, 0.48)');

  if (mouthOpenRatio <= 0.042) {
    return;
  }

  const streamW = Math.max(mouthWidth * 0.88, eyeDist * 0.52);
  const streamLen = faceHeight * 1.35;
  const colors = ['#ff1e1e', '#ff8c00', '#ffe600', '#1ee62c', '#00b7ff', '#8a2be2'];
  const bandW = streamW / colors.length;

  ctx.save();
  ctx.translate(upperInnerLip.x, upperInnerLip.y + eyeDist * 0.04);
  ctx.rotate(angle);

  // Glossy 6-color rainbow waterfall
  colors.forEach((col, i) => {
    const bx = -streamW / 2 + i * bandW;
    const sway = Math.sin(timeMs * 0.008 + i * 0.5) * eyeDist * 0.015;
    const grad = ctx.createLinearGradient(0, 0, 0, streamLen);
    grad.addColorStop(0, 'rgba(60, 20, 40, 0.45)');
    grad.addColorStop(0.08, col);
    grad.addColorStop(0.85, col);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.quadraticCurveTo(bx + sway, streamLen * 0.5, bx - streamW * 0.04 + sway, streamLen);
    ctx.lineTo(bx + bandW + streamW * 0.04 + sway, streamLen);
    ctx.quadraticCurveTo(bx + bandW + sway, streamLen * 0.5, bx + bandW + 0.5, 0);
    ctx.closePath();
    ctx.fill();
  });

  // Wet glossy sheen over rainbow
  const sheen = ctx.createLinearGradient(-streamW / 2, 0, streamW / 2, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.25, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(0.75, 'rgba(255,255,255,0.25)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-streamW / 2, 0, streamW, streamLen * 0.85);

  // Bright 4-point white star sparkles flowing down the rainbow
  for (let i = 0; i < 8; i++) {
    const t = ((timeMs * 0.00055 + i * 0.14) % 0.82) + 0.08;
    const sx = Math.sin(i * 2.4) * streamW * 0.36;
    const sy = t * streamLen;
    const sz = eyeDist * (0.14 + (i % 3) * 0.05);
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = sz * 0.7;
    drawSparkle(ctx, sx, sy, sz, '#ffffff');
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Blue Monarch Butterflies Scattered Directly on Face Skin (matches reference image)
 */
function drawButterflyEffect(
  ctx: CanvasRenderingContext2D,
  map: (idx: number) => { x: number; y: number },
  eyeDist: number,
  angle: number
) {
  // Exact facial skin landmark anchors (forehead, nose, cheeks, temples, jawline)
  const anchors: { idx: number; scale: number; rot: number }[] = [
    { idx: 10, scale: 0.24, rot: 0.25 },   // Top forehead
    { idx: 151, scale: 0.25, rot: -0.3 },  // Mid forehead
    { idx: 67, scale: 0.22, rot: 0.45 },   // Left forehead
    { idx: 297, scale: 0.24, rot: -0.4 },  // Right forehead
    { idx: 1, scale: 0.27, rot: 0.12 },    // Nose tip (signature center butterfly)
    { idx: 117, scale: 0.25, rot: -0.25 }, // Left cheek
    { idx: 346, scale: 0.25, rot: 0.3 },   // Right cheek
    { idx: 162, scale: 0.22, rot: -0.5 },  // Left temple
    { idx: 389, scale: 0.23, rot: 0.42 },  // Right temple
    { idx: 172, scale: 0.23, rot: 0.35 },  // Left jaw
    { idx: 397, scale: 0.23, rot: -0.32 }, // Right jaw
    { idx: 148, scale: 0.21, rot: -0.2 },  // Left chin
    { idx: 377, scale: 0.21, rot: 0.22 },  // Right chin
  ];

  anchors.forEach(({ idx, scale, rot }) => {
    const pt = map(idx);
    drawBlueMonarchButterfly(ctx, pt.x, pt.y, eyeDist * scale, angle + rot);
  });
}

function drawBlueMonarchButterfly(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = size * 0.18;
  ctx.shadowOffsetY = size * 0.08;

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side, 1);

    // Black scalloped outer wing silhouette
    ctx.fillStyle = '#09090b';
    // Upper wing
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.05);
    ctx.bezierCurveTo(size * 0.22, -size * 0.85, size * 0.96, -size * 0.62, size * 0.68, 0.04 * size);
    ctx.lineTo(0, size * 0.08);
    ctx.closePath();
    ctx.fill();

    // Lower wing
    ctx.beginPath();
    ctx.moveTo(0, size * 0.05);
    ctx.bezierCurveTo(size * 0.68, size * 0.06, size * 0.56, size * 0.68, 0, size * 0.42);
    ctx.closePath();
    ctx.fill();

    // Vibrant turquoise-blue inner wing fill
    const grad = ctx.createRadialGradient(size * 0.22, -size * 0.1, 0, size * 0.28, 0, size * 0.62);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.6, '#0891b2');
    grad.addColorStop(1, '#155e75');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(size * 0.06, -size * 0.06);
    ctx.bezierCurveTo(size * 0.22, -size * 0.66, size * 0.76, -size * 0.48, size * 0.54, 0.02 * size);
    ctx.lineTo(size * 0.06, size * 0.04);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(size * 0.06, size * 0.08);
    ctx.bezierCurveTo(size * 0.52, size * 0.1, size * 0.44, size * 0.52, size * 0.06, size * 0.34);
    ctx.closePath();
    ctx.fill();

    // Delicate black veins
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = Math.max(0.8, size * 0.045);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.55, -size * 0.3);
    ctx.moveTo(0, 0.05 * size);
    ctx.lineTo(size * 0.4, size * 0.26);
    ctx.stroke();

    ctx.restore();
  });

  // Body & antennae
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.05, size * 0.065, size * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Cute Fluffy Tabby Cat Head Mask + Pink Flower Sprout (matches reference image)
 */
function drawCatEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  leftEye: { x: number; y: number },
  rightEye: { x: number; y: number },
  forehead: { x: number; y: number },
  chin: { x: number; y: number },
  eyeDist: number,
  faceWidth: number,
  faceHeight: number,
  angle: number
) {
  const headR = Math.max(faceWidth * 0.72, faceHeight * 0.58);
  const headCenter = midpoint(forehead, chin);

  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);
  ctx.rotate(angle);

  // 1. Pink 5-Petal Doodle Flower + Green Leaf Sprout on Top of Head
  ctx.save();
  ctx.translate(0, -headR * 0.98);
  // Stem
  ctx.strokeStyle = '#3f2e26';
  ctx.lineWidth = Math.max(3, eyeDist * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, headR * 0.1);
  ctx.quadraticCurveTo(-eyeDist * 0.06, -eyeDist * 0.14, -eyeDist * 0.04, -eyeDist * 0.34);
  ctx.stroke();

  // Green leaf
  ctx.fillStyle = '#65a30d';
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = Math.max(2, eyeDist * 0.04);
  ctx.beginPath();
  ctx.ellipse(eyeDist * 0.14, -eyeDist * 0.1, eyeDist * 0.14, eyeDist * 0.07, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 5 Pink petals
  ctx.translate(-eyeDist * 0.05, -eyeDist * 0.38);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(
      Math.cos(a) * eyeDist * 0.13,
      Math.sin(a) * eyeDist * 0.13,
      eyeDist * 0.11,
      eyeDist * 0.08,
      a,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.stroke();
  }
  // Yellow flower center
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, eyeDist * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Pointed Furry Tabby Cat Ears
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(side * headR * 0.62, -headR * 0.62);
    ctx.rotate(side * 0.32);

    const ew = headR * 0.56;
    const eh = headR * 0.72;

    const earGrad = ctx.createLinearGradient(0, -eh, 0, 0);
    earGrad.addColorStop(0, '#4a3d33');
    earGrad.addColorStop(0.55, '#8c7d6d');
    earGrad.addColorStop(1, '#d6cdc0');
    ctx.fillStyle = earGrad;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.52, eh * 0.18);
    ctx.quadraticCurveTo(0, -eh * 1.05, ew * 0.52, eh * 0.18);
    ctx.closePath();
    ctx.fill();

    // Fluffy white inner ear
    ctx.fillStyle = '#f5f0e8';
    ctx.beginPath();
    ctx.moveTo(-ew * 0.3, eh * 0.08);
    ctx.quadraticCurveTo(0, -eh * 0.68, ew * 0.3, eh * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  });

  // 3. Round Chubby Fluffy Cat Head Base
  const headGrad = ctx.createRadialGradient(0, -headR * 0.06, headR * 0.15, 0, 0, headR * 1.15);
  headGrad.addColorStop(0, '#f5efe6');
  headGrad.addColorStop(0.55, '#dfd5c7');
  headGrad.addColorStop(0.88, '#bfb3a3');
  headGrad.addColorStop(1, '#9c8f7e');

  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, headR * 0.04, headR * 1.08, headR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tabby forehead stripes
  ctx.fillStyle = 'rgba(92, 76, 62, 0.55)';
  [-0.24, 0, 0.24].forEach((offset, i) => {
    ctx.beginPath();
    ctx.ellipse(
      offset * headR,
      -headR * 0.64,
      headR * (i === 1 ? 0.07 : 0.055),
      headR * 0.24,
      offset * 0.4,
      0,
      Math.PI * 2
    );
    ctx.fill();
  });

  ctx.restore();

  // 4. Big Glossy Green-Rimmed Cat Eyes
  [leftEye, rightEye].forEach((eye) => {
    ctx.save();
    ctx.translate(eye.x, eye.y);
    ctx.rotate(angle);

    const er = eyeDist * 0.26;
    // Black outer eye rim
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(0, 0, er * 1.08, er * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    // Green cat iris
    const irisGrad = ctx.createRadialGradient(0, er * 0.1, er * 0.2, 0, 0, er);
    irisGrad.addColorStop(0, '#86efac');
    irisGrad.addColorStop(0.7, '#4d7c0f');
    irisGrad.addColorStop(1, '#1a2e05');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, er * 0.96, er * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();

    // Huge glossy black pupil
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(0, 0, er * 0.72, er * 0.76, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp catchlight reflections
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.ellipse(-er * 0.28, -er * 0.26, er * 0.16, er * 0.12, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(er * 0.24, er * 0.22, er * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });

  // 5. Cute Pink Cat Nose + ":3" Mouth + Anime Pink Cheeks + Long White Whiskers
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  // Pink nose
  const ny = eyeDist * 0.34;
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.moveTo(-eyeDist * 0.14, ny - eyeDist * 0.05);
  ctx.quadraticCurveTo(0, ny - eyeDist * 0.09, eyeDist * 0.14, ny - eyeDist * 0.05);
  ctx.quadraticCurveTo(0, ny + eyeDist * 0.13, -eyeDist * 0.14, ny - eyeDist * 0.05);
  ctx.fill();

  // Cute :3 mouth
  ctx.strokeStyle = '#6b5b4f';
  ctx.lineWidth = Math.max(2, eyeDist * 0.032);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, ny + eyeDist * 0.08);
  ctx.lineTo(0, ny + eyeDist * 0.16);
  ctx.moveTo(0, ny + eyeDist * 0.16);
  ctx.quadraticCurveTo(-eyeDist * 0.12, ny + eyeDist * 0.26, -eyeDist * 0.24, ny + eyeDist * 0.15);
  ctx.moveTo(0, ny + eyeDist * 0.16);
  ctx.quadraticCurveTo(eyeDist * 0.12, ny + eyeDist * 0.26, eyeDist * 0.24, ny + eyeDist * 0.15);
  ctx.stroke();

  // Bright pink anime cheek blushes with 2 white diagonal shine lines
  [-1, 1].forEach((side) => {
    const cx = side * eyeDist * 0.72;
    const cy = eyeDist * 0.38;
    ctx.fillStyle = 'rgba(255, 105, 180, 0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, eyeDist * 0.22, eyeDist * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(2, eyeDist * 0.035);
    ctx.beginPath();
    ctx.moveTo(cx - eyeDist * 0.08, cy + eyeDist * 0.05);
    ctx.lineTo(cx - eyeDist * 0.01, cy - eyeDist * 0.05);
    ctx.moveTo(cx + eyeDist * 0.01, cy + eyeDist * 0.05);
    ctx.lineTo(cx + eyeDist * 0.08, cy - eyeDist * 0.05);
    ctx.stroke();
  });

  // Long delicate white whiskers fanning out
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1.4, eyeDist * 0.018);
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(side * eyeDist * 0.32, ny + eyeDist * (0.08 + i * 0.04));
      ctx.quadraticCurveTo(
        side * eyeDist * 0.72,
        ny + eyeDist * (0.14 + i * 0.14),
        side * eyeDist * (0.98 - i * 0.12),
        ny + eyeDist * (0.34 + i * 0.24)
      );
      ctx.stroke();
    }
  });

  ctx.restore();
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

/**
 * Classic 8-bit Pixel "Deal With It" / Thug Life Sunglasses (matches reference image)
 */
function drawSunglasses(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  faceWidth: number,
  eyeDist: number,
  angle: number
) {
  // 25 x 5 iconic pixel art grid: 1 = black, 2 = white reflection
  const grid = [
    '1111111111111111111111111',
    '0121211111000001212111110',
    '0112121111000001121211110',
    '0011211110000000112111100',
    '0001111100000000011111000',
  ];

  const cols = grid[0].length;
  const rows = grid.length;
  const totalW = Math.max(faceWidth * 1.02, eyeDist * 2.15);
  const px = totalW / cols;
  const totalH = px * rows;

  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y + px * 0.25);
  ctx.rotate(angle);
  ctx.imageSmoothingEnabled = false;

  const startX = -totalW / 2;
  const startY = -totalH * 0.35;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = grid[r][c];
      if (ch === '0') continue;
      ctx.fillStyle = ch === '2' ? '#ffffff' : '#050505';
      // Slight +0.4 overlap prevents sub-pixel hairline gaps between rotated rects
      ctx.fillRect(startX + c * px, startY + r * px, px + 0.4, px + 0.4);
    }
  }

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

  const rx = eyeDist * 1.55;
  const ry = eyeDist * 0.55;
  const baseY = -foreheadDist * 1.0;
  const numSpikes = 12;

  ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
  ctx.shadowBlur = eyeDist * 0.18;

  // Base circular band
  const bandGrad = ctx.createLinearGradient(-rx, baseY - ry, rx, baseY + ry);
  bandGrad.addColorStop(0, '#fde68a');
  bandGrad.addColorStop(0.5, '#f59e0b');
  bandGrad.addColorStop(1, '#fde68a');
  ctx.fillStyle = bandGrad;
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = Math.max(2, eyeDist * 0.04);
  ctx.beginPath();
  ctx.ellipse(0, baseY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spikes around the band
  for (let i = 0; i < numSpikes; i++) {
    const a = (i / numSpikes) * Math.PI * 2;
    const bx = Math.cos(a) * rx;
    const by = baseY + Math.sin(a) * ry;
    const outward = Math.sin(a) < 0 ? 1 : 0.6;
    const spikeH = eyeDist * (0.45 + 0.25 * Math.abs(Math.cos(a)));
    const tipX = bx * (1 + (spikeH / rx) * outward * 0.35);
    const tipY = by - spikeH * outward;

    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = Math.max(1.5, eyeDist * 0.03);
    ctx.beginPath();
    ctx.moveTo(bx - eyeDist * 0.08, by);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + eyeDist * 0.08, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jewels on alternating spikes
    if (i % 2 === 0) {
      ctx.fillStyle = i % 4 === 0 ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(tipX, tipY + eyeDist * 0.02, eyeDist * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Central jewel on top
  const topY = baseY - ry - eyeDist * 0.55;
  ctx.fillStyle = '#fef9c3';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = eyeDist * 0.25;
  ctx.beginPath();
  ctx.arc(0, topY, eyeDist * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = Math.max(3, eyeDist * 0.06);
  ctx.beginPath();
  ctx.moveTo(0, topY - eyeDist * 0.28);
  ctx.lineTo(0, topY + eyeDist * 0.28);
  ctx.moveTo(-eyeDist * 0.2, topY);
  ctx.lineTo(eyeDist * 0.2, topY);
  ctx.stroke();

  const glint = 0.7 + 0.3 * Math.sin(timeMs * 0.008);
  drawSparkle(ctx, 0, topY - eyeDist * 0.35, eyeDist * 0.18 * glint, '#fef9c3');

  ctx.restore();
}

/**
 * Glowing Red Neon Outline Devil Horns (matches reference image)
 */
function drawDevilEffect(
  ctx: CanvasRenderingContext2D,
  eyeCenter: { x: number; y: number },
  eyeDist: number,
  foreheadDist: number,
  angle: number
) {
  ctx.save();
  ctx.translate(eyeCenter.x, eyeCenter.y);
  ctx.rotate(angle);

  const hornBaseY = -foreheadDist * 0.92;
  const hornOffsetX = eyeDist * 0.68;
  const hornH = eyeDist * 0.85;
  const hornW = eyeDist * 0.34;

  const drawHornPath = (side: number) => {
    ctx.beginPath();
    // Outer curve from bottom-outer up to curved tip
    ctx.moveTo(side * hornW * 0.36, hornH * 0.25);
    ctx.bezierCurveTo(
      side * hornW * 0.78,
      -hornH * 0.18,
      side * hornW * 0.62,
      -hornH * 0.62,
      side * hornW * 0.26,
      -hornH * 0.88
    );
    // Inner curve from tip down-inward to open base
    ctx.bezierCurveTo(
      side * hornW * 0.18,
      -hornH * 0.45,
      side * hornW * 0.02,
      -hornH * 0.18,
      -side * hornW * 0.28,
      -hornH * 0.04
    );
  };

  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(side * hornOffsetX, hornBaseY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pass 1: Wide red outer neon aura
    ctx.shadowColor = '#ff0018';
    ctx.shadowBlur = eyeDist * 0.32;
    ctx.strokeStyle = 'rgba(255, 0, 24, 0.85)';
    ctx.lineWidth = Math.max(8, eyeDist * 0.16);
    drawHornPath(side);
    ctx.stroke();

    // Pass 2: Bright crimson mid glow
    ctx.shadowColor = '#ff1a35';
    ctx.shadowBlur = eyeDist * 0.16;
    ctx.strokeStyle = '#ff2a3c';
    ctx.lineWidth = Math.max(5, eyeDist * 0.1);
    drawHornPath(side);
    ctx.stroke();

    // Pass 3: Pure white neon tube core
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = eyeDist * 0.06;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, eyeDist * 0.062);
    drawHornPath(side);
    ctx.stroke();

    ctx.restore();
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
