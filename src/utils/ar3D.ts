import * as THREE from 'three';
import { mapLandmarkToCanvas, type FaceLandmark } from './faceEffects';
import type { FaceEffectId } from '../types/photobooth';

export type AR3DEffectId = 'crown';

export function is3DEffect(id: FaceEffectId): id is AR3DEffectId {
  return id === 'crown';
}

/**
 * Three.js 3D AR Renderer with Head Occluder for the 360° Royal Crown.
 */
export class AR3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private headGroup: THREE.Group;
  private smoothedQuat = new THREE.Quaternion();
  private hasQuat = false;
  private effectGroups: Record<AR3DEffectId, THREE.Group>;
  private rubyMat: THREE.MeshStandardMaterial;
  private emeraldMat: THREE.MeshStandardMaterial;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);

    const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x3b2f1e, 1.45);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5dc, 2.5);
    keyLight.position.set(4, 6, 8);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe4b5, 1.2);
    fillLight.position.set(-5, 2, 5);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.5);
    rimLight.position.set(0, 5, -6);
    this.scene.add(rimLight);

    this.rubyMat = new THREE.MeshStandardMaterial({
      color: 0x990f1e,
      emissive: 0x2a0206,
      metalness: 0.15,
      roughness: 0.08,
    });

    this.emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      emissive: 0x022c22,
      metalness: 0.15,
      roughness: 0.08,
    });

    this.headGroup = new THREE.Group();
    this.scene.add(this.headGroup);

    this.buildHeadOccluder();

    this.effectGroups = {
      crown: this.buildRoyalCrown(),
    };

    Object.values(this.effectGroups).forEach((g) => {
      g.visible = false;
      this.headGroup.add(g);
    });
  }

  private buildHeadOccluder() {
    const occluderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
    });

    const cylGeo = new THREE.CylinderGeometry(0.495, 0.46, 0.72, 48);
    const cylMesh = new THREE.Mesh(cylGeo, occluderMat);
    cylMesh.position.set(0, -0.02, -0.05);
    cylMesh.rotation.x = -0.05;
    cylMesh.renderOrder = 0;
    this.headGroup.add(cylMesh);

    const domeGeo = new THREE.SphereGeometry(0.495, 32, 20);
    domeGeo.scale(1.0, 0.72, 1.02);
    const domeMesh = new THREE.Mesh(domeGeo, occluderMat);
    domeMesh.position.set(0, 0.34, -0.05);
    domeMesh.renderOrder = 0;
    this.headGroup.add(domeMesh);
  }

  private buildRoyalCrown(): THREE.Group {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.17, -0.05);
    crownGroup.rotation.x = -0.06;

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b946,
      metalness: 0.86,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });

    const darkGoldMat = new THREE.MeshStandardMaterial({
      color: 0x9a6f18,
      metalness: 0.85,
      roughness: 0.32,
      side: THREE.DoubleSide,
    });

    const radius = 0.51;
    const bandHeight = 0.22;

    const bandMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.03, radius, bandHeight, 48, 1, true),
      goldMat
    );
    bandMesh.renderOrder = 1;
    crownGroup.add(bandMesh);

    const innerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.99, radius * 0.96, bandHeight * 0.96, 48, 1, true),
      darkGoldMat
    );
    innerMesh.renderOrder = 1;
    crownGroup.add(innerMesh);

    const bottomRimGeo = new THREE.TorusGeometry(radius, 0.018, 14, 64);
    bottomRimGeo.rotateX(Math.PI / 2);
    const bottomRim = new THREE.Mesh(bottomRimGeo, goldMat);
    bottomRim.position.y = -bandHeight / 2;
    bottomRim.renderOrder = 1;
    crownGroup.add(bottomRim);

    const topRimGeo = new THREE.TorusGeometry(radius * 1.03, 0.016, 14, 64);
    topRimGeo.rotateX(Math.PI / 2);
    const topRim = new THREE.Mesh(topRimGeo, goldMat);
    topRim.position.y = bandHeight / 2;
    topRim.renderOrder = 1;
    crownGroup.add(topRim);

    const midRidgeGeo = new THREE.TorusGeometry(radius * 1.018, 0.008, 10, 64);
    midRidgeGeo.rotateX(Math.PI / 2);
    const midRidge = new THREE.Mesh(midRidgeGeo, goldMat);
    midRidge.renderOrder = 1;
    crownGroup.add(midRidge);

    const jewelCount = 8;
    for (let i = 0; i < jewelCount; i++) {
      const theta = (i / jewelCount) * Math.PI * 2;
      const isFront = i === 0;
      const r = radius * 1.025;

      const holder = new THREE.Group();
      holder.position.set(Math.sin(theta) * r, 0, Math.cos(theta) * r);
      holder.rotation.y = theta;

      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(isFront ? 0.055 : 0.042, 0.012, 10, 24),
        goldMat
      );
      bezel.renderOrder = 1;
      holder.add(bezel);

      const gemGeo = new THREE.OctahedronGeometry(isFront ? 0.048 : 0.036, 1);
      gemGeo.scale(1, 1.08, 0.55);
      const gem = new THREE.Mesh(gemGeo, this.rubyMat);
      gem.position.z = 0.008;
      gem.renderOrder = 1;
      holder.add(gem);
      crownGroup.add(holder);

      const studTheta = theta + Math.PI / jewelCount;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), goldMat);
      stud.position.set(Math.sin(studTheta) * r, 0, Math.cos(studTheta) * r);
      stud.renderOrder = 1;
      crownGroup.add(stud);
    }

    const peakAngles = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
    peakAngles.forEach((theta, idx) => {
      const isFront = idx === 0;
      const peakGroup = new THREE.Group();
      const r = radius * 1.025;
      peakGroup.position.set(Math.sin(theta) * r, bandHeight / 2 - 0.01, Math.cos(theta) * r);
      peakGroup.rotation.y = theta;
      peakGroup.rotation.x = -0.08;

      const peakH = isFront ? 0.24 : 0.17;
      const peakW = isFront ? 0.17 : 0.12;

      const shape = new THREE.Shape();
      shape.moveTo(-peakW, 0);
      shape.quadraticCurveTo(-peakW * 0.35, peakH * 0.45, 0, peakH);
      shape.quadraticCurveTo(peakW * 0.35, peakH * 0.45, peakW, 0);
      shape.closePath();

      const peakGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      peakGeo.translate(0, 0, -0.009);
      const peakMesh = new THREE.Mesh(peakGeo, goldMat);
      peakMesh.renderOrder = 1;
      peakGroup.add(peakMesh);

      if (isFront) {
        const emeraldBezel = new THREE.Mesh(
          new THREE.TorusGeometry(0.036, 0.008, 10, 20),
          goldMat
        );
        emeraldBezel.position.set(0, peakH * 0.42, 0.012);
        emeraldBezel.renderOrder = 1;
        peakGroup.add(emeraldBezel);

        const emerald = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), this.emeraldMat);
        emerald.scale.set(1, 1, 0.55);
        emerald.position.set(0, peakH * 0.42, 0.016);
        emerald.renderOrder = 1;
        peakGroup.add(emerald);

        const fleurGroup = new THREE.Group();
        fleurGroup.position.set(0, peakH - 0.02, 0);

        const centerPetal = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 16), goldMat);
        centerPetal.scale.set(0.65, 2.0, 0.44);
        centerPetal.position.y = 0.08;
        centerPetal.renderOrder = 1;
        fleurGroup.add(centerPetal);

        [-1, 1].forEach((side) => {
          const sidePetal = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 14), goldMat);
          sidePetal.scale.set(0.55, 1.5, 0.42);
          sidePetal.position.set(side * 0.048, 0.042, 0);
          sidePetal.rotation.z = -side * 0.62;
          sidePetal.renderOrder = 1;
          fleurGroup.add(sidePetal);
        });

        const topRuby = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), this.rubyMat);
        topRuby.position.set(0, 0.018, 0.016);
        topRuby.renderOrder = 1;
        fleurGroup.add(topRuby);

        peakGroup.add(fleurGroup);
      }

      crownGroup.add(peakGroup);
    });

    [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4].forEach((theta) => {
      const r = radius * 1.025;
      const miniPeak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 6), goldMat);
      miniPeak.position.set(Math.sin(theta) * r, bandHeight / 2 + 0.035, Math.cos(theta) * r);
      miniPeak.renderOrder = 1;
      crownGroup.add(miniPeak);
    });

    return crownGroup;
  }

  public render(
    effectId: AR3DEffectId,
    landmarks: FaceLandmark[],
    matrixData: Float32Array | null,
    videoW: number,
    videoH: number,
    destW: number,
    destH: number,
    mirror = true,
    _timeMs = 0
  ): HTMLCanvasElement | null {
    if (landmarks.length < 468 || !videoW || !videoH || !destW || !destH) {
      return null;
    }

    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== destW || size.y !== destH) {
      this.renderer.setSize(destW, destH, false);
      this.camera.aspect = destW / destH;
      this.camera.updateProjectionMatrix();
    }

    const map = (idx: number) =>
      mapLandmarkToCanvas(landmarks[idx], videoW, videoH, 0, 0, destW, destH, mirror);

    const forehead = map(10);
    const faceLeft = map(234);
    const faceRight = map(454);
    const chin = map(152);

    const headCenterX = (faceLeft.x + faceRight.x) / 2;
    const headCenterY = forehead.y * 0.96 + chin.y * 0.04;
    const faceWidthPx = Math.hypot(faceRight.x - faceLeft.x, faceRight.y - faceLeft.y);

    const camDist = this.camera.position.z;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const worldH = 2 * camDist * Math.tan(vFovRad / 2);
    const worldW = worldH * this.camera.aspect;

    const wx = (headCenterX / destW - 0.5) * worldW;
    const wy = -(headCenterY / destH - 0.5) * worldH;
    const worldFaceWidth = (faceWidthPx / destW) * worldW;

    this.headGroup.position.set(wx, wy, 0);

    const targetQuat = new THREE.Quaternion();
    let yawRad = 0;
    if (matrixData && matrixData.length === 16) {
      const mat = new THREE.Matrix4().fromArray(matrixData);
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();
      mat.decompose(pos, targetQuat, scl);

      const euler = new THREE.Euler().setFromQuaternion(targetQuat, 'YXZ');
      yawRad = euler.y;
      if (mirror) {
        euler.y = -euler.y;
        euler.z = -euler.z;
        targetQuat.setFromEuler(euler);
      }
    } else {
      const roll = Math.atan2(faceRight.y - faceLeft.y, faceRight.x - faceLeft.x);
      targetQuat.setFromEuler(new THREE.Euler(0, 0, -roll));
    }

    const yawComp = 1 / Math.max(0.72, Math.cos(yawRad));
    const scale = worldFaceWidth * 1.12 * Math.min(1.22, yawComp);
    this.headGroup.scale.set(scale, scale, scale * 1.14);

    if (!this.hasQuat) {
      this.smoothedQuat.copy(targetQuat);
      this.hasQuat = true;
    } else {
      this.smoothedQuat.slerp(targetQuat, 0.55);
    }
    this.headGroup.quaternion.copy(this.smoothedQuat);

    (Object.keys(this.effectGroups) as AR3DEffectId[]).forEach((key) => {
      this.effectGroups[key].visible = key === effectId;
    });

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  public dispose() {
    this.renderer.dispose();
  }
}
