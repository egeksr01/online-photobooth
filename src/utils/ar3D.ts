import * as THREE from 'three';
import { mapLandmarkToCanvas, type FaceLandmark } from './faceEffects';
import type { FaceEffectId } from '../types/photobooth';

export type AR3DEffectId = Exclude<FaceEffectId, 'none' | 'hearteyes'>;

export function is3DEffect(id: FaceEffectId): id is AR3DEffectId {
  return id !== 'none' && id !== 'hearteyes';
}

/**
 * Unified Three.js 3D AR Renderer with Head Occluder.
 * Renders 3D Crown, Sunglasses, Devil Horns, Cat, Dog, Butterfly Halo, and Rainbow
 * anchored to MediaPipe 3D facial transformation matrix + landmarks.
 */
export class AR3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private headGroup: THREE.Group;
  private smoothedQuat = new THREE.Quaternion();
  private hasQuat = false;

  private effectGroups: Record<AR3DEffectId, THREE.Group>;

  // Animated sub-parts
  private dogEarLeft!: THREE.Group;
  private dogEarRight!: THREE.Group;
  private dogTongue!: THREE.Group;
  private dogNose!: THREE.Group;

  private catNose!: THREE.Group;
  private catWhiskers!: THREE.Group;

  private glassesGroup!: THREE.Group;

  private devilEmbers: THREE.Mesh[] = [];

  private butterflyWings: { left: THREE.Group; right: THREE.Group; root: THREE.Group; baseY: number; phase: number }[] = [];
  private butterflyDust: THREE.Mesh[] = [];

  private rainbowStream!: THREE.Group;
  private rainbowBands: THREE.Mesh[] = [];
  private rainbowMouthGroup!: THREE.Group;
  private rainbowStars: THREE.Mesh[] = [];

  // Shared materials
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

    // Studio Lighting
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
      glasses: this.buildSunglasses(),
      devil: this.buildDevilHorns(),
      cat: this.buildCat(),
      dog: this.buildDog(),
      butterfly: this.buildButterflyHalo(),
      rainbow: this.buildRainbow(),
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

    // Cranium cylinder + dome so back of 3D effects (crown, glasses arms, halo, ears)
    // cleanly hide behind the user's real head and hair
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

  private buildSunglasses(): THREE.Group {
    const group = new THREE.Group();
    this.glassesGroup = group;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      metalness: 0.75,
      roughness: 0.2,
    });

    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0x1e1b4b,
      metalness: 0.35,
      roughness: 0.05,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const lensW = 0.28;
    const lensH = 0.19;

    const lensShape = new THREE.Shape();
    const r = 0.045;
    lensShape.moveTo(-lensW / 2 + r, lensH / 2);
    lensShape.lineTo(lensW / 2 - r, lensH / 2);
    lensShape.quadraticCurveTo(lensW / 2, lensH / 2, lensW / 2, lensH / 2 - r);
    lensShape.lineTo(lensW / 2, -lensH / 2 + r * 1.5);
    lensShape.quadraticCurveTo(lensW / 2, -lensH / 2, 0, -lensH / 2);
    lensShape.quadraticCurveTo(-lensW / 2, -lensH / 2, -lensW / 2, -lensH / 2 + r * 1.5);
    lensShape.lineTo(-lensW / 2, lensH / 2 - r);
    lensShape.quadraticCurveTo(-lensW / 2, lensH / 2, -lensW / 2 + r, lensH / 2);

    const lensGeo = new THREE.ShapeGeometry(lensShape);
    const rimGeo = new THREE.ExtrudeGeometry(lensShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.012,
      bevelSegments: 2,
    });

    [-1, 1].forEach((side) => {
      const lensHolder = new THREE.Group();
      lensHolder.position.set(side * 0.2, 0, 0.44);
      lensHolder.rotation.y = side * 0.14;

      const rim = new THREE.Mesh(rimGeo, frameMat);
      rim.position.z = -0.012;
      rim.renderOrder = 1;
      lensHolder.add(rim);

      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.z = 0.018;
      lens.renderOrder = 1;
      lensHolder.add(lens);

      group.add(lensHolder);

      // 3D Temple arms wrapping back to ears (occluded by HeadOccluder when turning!)
      const armGeo = new THREE.BoxGeometry(0.02, 0.026, 0.56);
      const arm = new THREE.Mesh(armGeo, frameMat);
      arm.position.set(side * 0.42, 0.04, 0.18);
      arm.rotation.y = side * 0.12;
      arm.renderOrder = 1;
      group.add(arm);
    });

    // Nose bridge
    const bridgeGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.14, 12);
    bridgeGeo.rotateZ(Math.PI / 2);
    const bridge = new THREE.Mesh(bridgeGeo, frameMat);
    bridge.position.set(0, 0.04, 0.45);
    bridge.renderOrder = 1;
    group.add(bridge);

    return group;
  }

  private buildDevilHorns(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 0.2, -0.04);

    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x450a0a,
      metalness: 0.45,
      roughness: 0.22,
    });

    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.28, -0.02, 0.22),
        new THREE.Vector3(side * 0.36, 0.16, 0.24),
        new THREE.Vector3(side * 0.42, 0.34, 0.18),
        new THREE.Vector3(side * 0.35, 0.48, 0.12),
      ]);

      // Tapered horn using stacked segments along curve
      const segments = 16;
      for (let i = 0; i < segments; i++) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const p0 = curve.getPoint(t0);
        const p1 = curve.getPoint(t1);
        const r0 = 0.085 * (1 - t0 * 0.88);
        const r1 = 0.085 * (1 - t1 * 0.88);
        const len = p0.distanceTo(p1);

        const segGeo = new THREE.CylinderGeometry(r1, r0, len * 1.1, 16);
        const seg = new THREE.Mesh(segGeo, hornMat);
        seg.position.copy(p0).lerp(p1, 0.5);
        seg.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          p1.clone().sub(p0).normalize()
        );
        seg.renderOrder = 1;
        group.add(seg);
      }
    });

    // Floating 3D embers
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    for (let i = 0; i < 6; i++) {
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), emberMat);
      ember.position.set((i - 2.5) * 0.18, 0.25 + (i % 3) * 0.12, 0.18);
      ember.renderOrder = 1;
      this.devilEmbers.push(ember);
      group.add(ember);
    }

    return group;
  }

  private buildCat(): THREE.Group {
    const group = new THREE.Group();

    const outerEarMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.2,
      roughness: 0.55,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({
      color: 0xfda4af,
      emissive: 0x4c0519,
      roughness: 0.4,
    });

    // 3D Sculpted Cat Ears
    [-1, 1].forEach((side) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.34, 0.34, 0.02);
      earGroup.rotation.z = -side * 0.28;
      earGroup.rotation.y = side * 0.18;

      const outerGeo = new THREE.ConeGeometry(0.18, 0.38, 4);
      outerGeo.rotateY(Math.PI / 4);
      outerGeo.scale(1.0, 1.0, 0.55);
      const outer = new THREE.Mesh(outerGeo, outerEarMat);
      outer.renderOrder = 1;
      earGroup.add(outer);

      const innerGeo = new THREE.ConeGeometry(0.11, 0.26, 4);
      innerGeo.rotateY(Math.PI / 4);
      innerGeo.scale(1.0, 1.0, 0.4);
      const inner = new THREE.Mesh(innerGeo, innerEarMat);
      inner.position.set(0, -0.02, 0.045);
      inner.renderOrder = 1;
      earGroup.add(inner);

      group.add(earGroup);
    });

    // 3D Cute Pink Cat Nose
    this.catNose = new THREE.Group();
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.25,
      metalness: 0.1,
    });
    const noseGeo = new THREE.SphereGeometry(0.058, 16, 16);
    noseGeo.scale(1.25, 0.85, 0.75);
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.renderOrder = 1;
    this.catNose.add(noseMesh);
    group.add(this.catNose);

    // 3D Curved Whiskers
    this.catWhiskers = new THREE.Group();
    const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    [-1, 1].forEach((side) => {
      [-1, 0, 1].forEach((row) => {
        const wGeo = new THREE.CylinderGeometry(0.005, 0.002, 0.34, 8);
        wGeo.rotateZ(Math.PI / 2);
        const wMesh = new THREE.Mesh(wGeo, whiskerMat);
        wMesh.position.set(side * 0.28, row * 0.038, 0.02);
        wMesh.rotation.z = side * row * 0.18;
        wMesh.rotation.y = -side * 0.25;
        wMesh.renderOrder = 1;
        this.catWhiskers.add(wMesh);
      });
    });
    group.add(this.catWhiskers);

    return group;
  }

  private buildDog(): THREE.Group {
    const group = new THREE.Group();

    const earMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.6,
      metalness: 0.05,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.65,
    });

    const createFloppyEar = (side: number) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.46, 0.24, -0.02);
      earPivot.rotation.z = side * 0.18;

      const earGeo = new THREE.SphereGeometry(0.18, 20, 20);
      earGeo.scale(0.68, 1.9, 0.42);
      const earMesh = new THREE.Mesh(earGeo, earMat);
      earMesh.position.set(side * 0.06, -0.26, 0.04);
      earMesh.rotation.z = side * 0.2;
      earMesh.renderOrder = 1;
      earPivot.add(earMesh);

      const innerGeo = new THREE.SphereGeometry(0.11, 16, 16);
      innerGeo.scale(0.6, 1.5, 0.35);
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.position.set(side * 0.05, -0.26, 0.08);
      innerMesh.rotation.z = side * 0.2;
      innerMesh.renderOrder = 1;
      earPivot.add(innerMesh);

      return earPivot;
    };

    this.dogEarLeft = createFloppyEar(-1);
    this.dogEarRight = createFloppyEar(1);
    group.add(this.dogEarLeft);
    group.add(this.dogEarRight);

    // 3D Glossy Puppy Nose
    this.dogNose = new THREE.Group();
    const noseMat = new THREE.MeshPhysicalMaterial({
      color: 0x1c1917,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const noseGeo = new THREE.SphereGeometry(0.095, 20, 20);
    noseGeo.scale(1.3, 0.9, 0.85);
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.renderOrder = 1;
    this.dogNose.add(noseMesh);
    group.add(this.dogNose);

    // 3D Interactive Pink Tongue
    this.dogTongue = new THREE.Group();
    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.25,
    });
    const tongueGeo = new THREE.SphereGeometry(0.11, 20, 20);
    tongueGeo.scale(0.92, 1.65, 0.38);
    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    tongueMesh.position.set(0, -0.14, 0.04);
    tongueMesh.rotation.x = 0.28;
    tongueMesh.renderOrder = 1;
    this.dogTongue.add(tongueMesh);
    this.dogTongue.visible = false;
    group.add(this.dogTongue);

    return group;
  }

  private buildButterflyHalo(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 0.38, -0.04);

    const palette = [
      [0xf472b6, 0xfde047],
      [0x38bdf8, 0xc084fc],
      [0xfbbf24, 0xfb7185],
      [0xc084fc, 0x38bdf8],
      [0xfde047, 0xf472b6],
    ];

    // Orbit 5 3D butterflies in a 360-degree halo around the head
    const count = 5;
    for (let i = 0; i < count; i++) {
      const theta = ((i - 2) / 2.2) * 1.1; // arc around front & sides
      const r = 0.62;
      const root = new THREE.Group();
      const baseY = Math.cos(theta) * 0.08;
      root.position.set(Math.sin(theta) * r, baseY, Math.cos(theta) * r - 0.05);
      root.rotation.y = theta;

      const [c1, c2] = palette[i % palette.length];
      const wingMat = new THREE.MeshStandardMaterial({
        color: c1,
        emissive: c2,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        side: THREE.DoubleSide,
      });
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.4 });

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.08, 6, 12), bodyMat);
      body.renderOrder = 1;
      root.add(body);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.bezierCurveTo(0.06, 0.14, 0.2, 0.1, 0.14, -0.01);
      wingShape.bezierCurveTo(0.14, -0.09, 0.05, -0.1, 0, -0.03);
      const wingGeo = new THREE.ShapeGeometry(wingShape);

      const leftWing = new THREE.Group();
      const leftMesh = new THREE.Mesh(wingGeo, wingMat);
      leftMesh.scale.x = -1;
      leftMesh.renderOrder = 1;
      leftWing.add(leftMesh);

      const rightWing = new THREE.Group();
      const rightMesh = new THREE.Mesh(wingGeo, wingMat);
      rightMesh.renderOrder = 1;
      rightWing.add(rightMesh);

      root.add(leftWing);
      root.add(rightWing);
      group.add(root);

      this.butterflyWings.push({
        left: leftWing,
        right: rightWing,
        root,
        baseY,
        phase: i * 1.3,
      });
    }

    const dustMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 8; i++) {
      const dust = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), dustMat);
      const a = (i / 8) * Math.PI * 2;
      dust.position.set(Math.sin(a) * 0.58, 0.05, Math.cos(a) * 0.58);
      dust.renderOrder = 1;
      this.butterflyDust.push(dust);
      group.add(dust);
    }

    return group;
  }

  private buildRainbow(): THREE.Group {
    const group = new THREE.Group();
    this.rainbowMouthGroup = new THREE.Group();
    group.add(this.rainbowMouthGroup);

    // 3D Fluffy Clouds at mouth corners
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    [-0.14, 0.14].forEach((cx) => {
      const puff1 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 14), cloudMat);
      puff1.position.set(cx, 0, 0.02);
      puff1.renderOrder = 1;
      this.rainbowMouthGroup.add(puff1);

      const puff2 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), cloudMat);
      puff2.position.set(cx * 1.45, -0.015, 0.01);
      puff2.renderOrder = 1;
      this.rainbowMouthGroup.add(puff2);
    });

    // 3D Rainbow 6-band stream
    this.rainbowStream = new THREE.Group();
    const colors = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x3b82f6, 0xa855f7];
    const bandW = 0.042;
    const totalW = bandW * colors.length;
    colors.forEach((col, i) => {
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      const bandGeo = new THREE.BoxGeometry(bandW * 1.05, 0.78, 0.06);
      const band = new THREE.Mesh(bandGeo, mat);
      band.position.set(-totalW / 2 + bandW * (i + 0.5), -0.4, 0.04);
      band.renderOrder = 1;
      this.rainbowBands.push(band);
      this.rainbowStream.add(band);
    });
    this.rainbowStream.visible = false;
    this.rainbowMouthGroup.add(this.rainbowStream);

    // Orbiting 3D Golden Stars
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.4,
      metalness: 0.6,
      roughness: 0.2,
    });
    for (let i = 0; i < 6; i++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), starMat);
      const a = (i / 6) * Math.PI * 2;
      star.position.set(Math.sin(a) * 0.56, 0.26, Math.cos(a) * 0.56);
      star.renderOrder = 1;
      this.rainbowStars.push(star);
      group.add(star);
    }

    return group;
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
    timeMs = 0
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
    const noseTip = map(1);
    const leftEye = {
      x: (map(33).x + map(133).x) / 2,
      y: (map(33).y + map(133).y) / 2,
    };
    const rightEye = {
      x: (map(362).x + map(263).x) / 2,
      y: (map(362).y + map(263).y) / 2,
    };
    const eyeCenter = {
      x: (leftEye.x + rightEye.x) / 2,
      y: (leftEye.y + rightEye.y) / 2,
    };
    const upperLip = map(13);
    const lowerLip = map(14);
    const mouthCenter = {
      x: (upperLip.x + lowerLip.x) / 2,
      y: (upperLip.y + lowerLip.y) / 2,
    };

    const headCenterX = (faceLeft.x + faceRight.x) / 2;
    const headCenterY = forehead.y * 0.96 + chin.y * 0.04;

    const faceWidthPx = Math.hypot(faceRight.x - faceLeft.x, faceRight.y - faceLeft.y);
    const faceHeightPx = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
    const mouthOpenRatio =
      Math.hypot(lowerLip.x - upperLip.x, lowerLip.y - upperLip.y) / Math.max(1, faceHeightPx);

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

    // Toggle active 3D effect group
    (Object.keys(this.effectGroups) as AR3DEffectId[]).forEach((key) => {
      this.effectGroups[key].visible = key === effectId;
    });

    // Dynamic landmark-relative Y offsets inside headGroup
    const scalePx = Math.max(1, faceWidthPx * 1.12 * Math.min(1.22, yawComp));
    const eyeLocalY = -Math.hypot(eyeCenter.x - forehead.x, eyeCenter.y - forehead.y) / scalePx;
    const noseLocalY = -Math.hypot(noseTip.x - forehead.x, noseTip.y - forehead.y) / scalePx;
    const mouthLocalY = -Math.hypot(mouthCenter.x - forehead.x, mouthCenter.y - forehead.y) / scalePx;

    if (effectId === 'glasses') {
      this.glassesGroup.position.set(0, eyeLocalY, 0);
    } else if (effectId === 'cat') {
      this.catNose.position.set(0, noseLocalY, 0.52);
      this.catWhiskers.position.set(0, noseLocalY - 0.04, 0.44);
    } else if (effectId === 'dog') {
      this.dogNose.position.set(0, noseLocalY, 0.53);
      this.dogEarLeft.rotation.z = -0.18 + Math.sin(timeMs * 0.005) * 0.06;
      this.dogEarRight.rotation.z = 0.18 - Math.sin(timeMs * 0.005) * 0.06;
      if (mouthOpenRatio > 0.048) {
        this.dogTongue.visible = true;
        this.dogTongue.position.set(0, mouthLocalY, 0.46);
        const pant = 1 + Math.sin(timeMs * 0.015) * 0.1;
        this.dogTongue.scale.set(1, pant, 1);
      } else {
        this.dogTongue.visible = false;
      }
    } else if (effectId === 'devil') {
      this.devilEmbers.forEach((e, i) => {
        const cycle = ((timeMs * 0.0005 + i * 0.18) % 1);
        e.position.y = 0.18 + cycle * 0.45;
        e.scale.setScalar(1 - cycle * 0.6);
      });
    } else if (effectId === 'butterfly') {
      this.butterflyWings.forEach((b) => {
        const flap = Math.sin(timeMs * 0.015 + b.phase) * 0.72;
        b.left.rotation.y = flap;
        b.right.rotation.y = -flap;
        b.root.position.y = b.baseY + Math.sin(timeMs * 0.004 + b.phase) * 0.04;
      });
      this.butterflyDust.forEach((d, i) => {
        d.rotation.y = timeMs * 0.003 + i;
        d.position.y = 0.04 + Math.sin(timeMs * 0.005 + i) * 0.08;
      });
    } else if (effectId === 'rainbow') {
      this.rainbowMouthGroup.position.set(0, mouthLocalY, 0.46);
      this.rainbowStream.visible = mouthOpenRatio > 0.045;
      if (this.rainbowStream.visible) {
        this.rainbowBands.forEach((band, i) => {
          band.position.z = 0.04 + Math.sin(timeMs * 0.012 + i * 0.7) * 0.018;
        });
      }
      this.rainbowStars.forEach((star, i) => {
        const a = (i / 6) * Math.PI * 2 + timeMs * 0.0015;
        star.position.set(Math.sin(a) * 0.58, 0.26 + Math.sin(timeMs * 0.005 + i) * 0.05, Math.cos(a) * 0.58);
        star.rotation.y = timeMs * 0.004;
      });
    }

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  public dispose() {
    this.renderer.dispose();
  }
}
