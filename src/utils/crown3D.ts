import * as THREE from 'three';
import { mapLandmarkToCanvas, type FaceLandmark } from './faceEffects';

/**
 * Self-contained Three.js 3D Royal Crown renderer with a 3D Head Occluder.
 * Uses MediaPipe's 3D facial transformation matrix for true 3D yaw/pitch/roll
 * and object-cover-mapped 2D landmarks for pixel-exact forehead anchoring & scale.
 */
export class Crown3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private headGroup: THREE.Group;
  private smoothedQuat = new THREE.Quaternion();
  private hasQuat = false;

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

    // Camera looking at z = 0 from z = 10
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);

    // Studio Lighting for realistic metallic gold & gemstone reflections
    const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x3b2f1e, 1.35);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3d1, 2.6);
    keyLight.position.set(4, 6, 8);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe4b5, 1.2);
    fillLight.position.set(-5, 2, 5);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.5);
    rimLight.position.set(0, 5, -6);
    this.scene.add(rimLight);

    this.headGroup = new THREE.Group();
    this.scene.add(this.headGroup);

    this.buildHeadOccluder();
    this.buildRoyalCrown();
  }

  /**
   * Invisible 3D head volume that writes to depth buffer only.
   * Matches the crown's inner radius so the back/interior of the crown is
   * cleanly occluded by the user's real head and hair.
   */
  private buildHeadOccluder() {
    const occluderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
    });

    // Main cranium cylinder inside the crown band (blocks back inner wall completely)
    const cylGeo = new THREE.CylinderGeometry(0.495, 0.46, 0.56, 48);
    const cylMesh = new THREE.Mesh(cylGeo, occluderMat);
    cylMesh.position.set(0, 0.08, -0.05);
    cylMesh.rotation.x = -0.06;
    cylMesh.renderOrder = 0;
    this.headGroup.add(cylMesh);

    // Top skull dome so hair above the band occludes the rear peaks
    const domeGeo = new THREE.SphereGeometry(0.495, 32, 20);
    domeGeo.scale(1.0, 0.72, 1.02);
    const domeMesh = new THREE.Mesh(domeGeo, occluderMat);
    domeMesh.position.set(0, 0.34, -0.05);
    domeMesh.renderOrder = 0;
    this.headGroup.add(domeMesh);
  }

  /**
   * Builds a 360-degree 3D Royal Crown with metallic gold bands,
   * center & side peaks, fleur-de-lis crest, studs, and ruby/emerald gems.
   */
  private buildRoyalCrown() {
    const crownGroup = new THREE.Group();
    // Seat on upper forehead / hairline (well above eyebrows)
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

    const rubyMat = new THREE.MeshStandardMaterial({
      color: 0x990f1e,
      emissive: 0x2a0206,
      metalness: 0.15,
      roughness: 0.08,
    });

    const emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      emissive: 0x022c22,
      metalness: 0.15,
      roughness: 0.08,
    });

    const radius = 0.51;
    const bandHeight = 0.22;

    // 1. Main Cylindrical Crown Band (360° around head)
    const bandGeo = new THREE.CylinderGeometry(radius * 1.03, radius, bandHeight, 48, 1, true);
    const bandMesh = new THREE.Mesh(bandGeo, goldMat);
    bandMesh.renderOrder = 1;
    crownGroup.add(bandMesh);

    // Inner dark gold lining
    const innerGeo = new THREE.CylinderGeometry(radius * 0.99, radius * 0.96, bandHeight * 0.96, 48, 1, true);
    const innerMesh = new THREE.Mesh(innerGeo, darkGoldMat);
    innerMesh.renderOrder = 1;
    crownGroup.add(innerMesh);

    // 2. Top & Bottom Molded Gold Rims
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

    // Center decorative raised ridge line
    const midRidgeGeo = new THREE.TorusGeometry(radius * 1.018, 0.008, 10, 64);
    midRidgeGeo.rotateX(Math.PI / 2);
    const midRidge = new THREE.Mesh(midRidgeGeo, goldMat);
    midRidge.position.y = 0;
    midRidge.renderOrder = 1;
    crownGroup.add(midRidge);

    // 3. Band Jewels & Gold Studs all around the 360° circumference
    const jewelCount = 8;
    for (let i = 0; i < jewelCount; i++) {
      const theta = (i / jewelCount) * Math.PI * 2;
      const isFront = i === 0;
      const r = radius * 1.025;

      // Gold bezel + faceted ruby
      const holder = new THREE.Group();
      holder.position.set(Math.sin(theta) * r, 0, Math.cos(theta) * r);
      holder.rotation.y = theta;

      const bezelGeo = new THREE.TorusGeometry(isFront ? 0.055 : 0.042, 0.012, 10, 24);
      const bezel = new THREE.Mesh(bezelGeo, goldMat);
      bezel.renderOrder = 1;
      holder.add(bezel);

      const gemGeo = new THREE.OctahedronGeometry(isFront ? 0.048 : 0.036, 1);
      gemGeo.scale(1, 1.08, 0.55);
      const gem = new THREE.Mesh(gemGeo, rubyMat);
      gem.position.z = 0.008;
      gem.renderOrder = 1;
      holder.add(gem);

      crownGroup.add(holder);

      // Gold stud midway between jewels
      const studTheta = theta + Math.PI / jewelCount;
      const studGeo = new THREE.SphereGeometry(0.016, 12, 12);
      const stud = new THREE.Mesh(studGeo, goldMat);
      stud.position.set(Math.sin(studTheta) * r, 0, Math.cos(studTheta) * r);
      stud.renderOrder = 1;
      crownGroup.add(stud);
    }

    // 4. Triangular Peaks & Fleur-de-lis around the crown (front + sides + back)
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

      // Triangular gold peak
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
        // Emerald gem on front peak
        const emeraldBezel = new THREE.Mesh(
          new THREE.TorusGeometry(0.036, 0.008, 10, 20),
          goldMat
        );
        emeraldBezel.position.set(0, peakH * 0.42, 0.012);
        emeraldBezel.renderOrder = 1;
        peakGroup.add(emeraldBezel);

        const emerald = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 1), emeraldMat);
        emerald.scale.set(1, 1, 0.55);
        emerald.position.set(0, peakH * 0.42, 0.016);
        emerald.renderOrder = 1;
        peakGroup.add(emerald);

        // Fleur-de-lis (3-petal royal crest) seamlessly joined to front peak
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

        // Small top ruby at base of fleur-de-lis
        const topRuby = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), rubyMat);
        topRuby.position.set(0, 0.018, 0.016);
        topRuby.renderOrder = 1;
        fleurGroup.add(topRuby);

        peakGroup.add(fleurGroup);
      }

      crownGroup.add(peakGroup);
    });

    // Small intermediate peaks at 45° diagonals
    [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4].forEach((theta) => {
      const r = radius * 1.025;
      const miniPeak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 6), goldMat);
      miniPeak.position.set(Math.sin(theta) * r, bandHeight / 2 + 0.035, Math.cos(theta) * r);
      miniPeak.renderOrder = 1;
      crownGroup.add(miniPeak);
    });

    this.headGroup.add(crownGroup);
  }

  /**
   * Renders the 3D crown onto its internal WebGL canvas aligned to the target rect,
   * then returns the canvas so it can be drawn onto either the live overlay or captureFrame().
   */
  public render(
    landmarks: FaceLandmark[],
    matrixData: Float32Array | null,
    videoW: number,
    videoH: number,
    destW: number,
    destH: number,
    mirror = true
  ): HTMLCanvasElement | null {
    if (landmarks.length < 468 || !videoW || !videoH || !destW || !destH) {
      return null;
    }

    // Resize WebGL renderer only when dimensions change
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

    // Horizontal center of head & vertical anchor right at upper forehead / hairline
    const headCenterX = (faceLeft.x + faceRight.x) / 2;
    const headCenterY = forehead.y * 0.96 + chin.y * 0.04;

    const faceWidthPx = Math.hypot(faceRight.x - faceLeft.x, faceRight.y - faceLeft.y);

    // Convert pixel coordinates to Three.js world space at z = 0
    const camDist = this.camera.position.z;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const worldH = 2 * camDist * Math.tan(vFovRad / 2);
    const worldW = worldH * this.camera.aspect;

    const wx = (headCenterX / destW - 0.5) * worldW;
    const wy = -(headCenterY / destH - 0.5) * worldH;
    const worldFaceWidth = (faceWidthPx / destW) * worldW;

    this.headGroup.position.set(wx, wy, 0);

    // Extract 3D rotation quaternion from MediaPipe's 4x4 transformation matrix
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
        // Mirroring across X axis flips yaw (y) and roll (z)
        euler.y = -euler.y;
        euler.z = -euler.z;
        targetQuat.setFromEuler(euler);
      }
    } else {
      // Fallback 2D roll if matrix is unavailable
      const roll = Math.atan2(faceRight.y - faceLeft.y, faceRight.x - faceLeft.x);
      targetQuat.setFromEuler(new THREE.Euler(0, 0, -roll));
    }

    // Compensate for 2D foreshortening when head turns sideways so crown stays wide enough
    const yawComp = 1 / Math.max(0.72, Math.cos(yawRad));
    const scale = worldFaceWidth * 1.12 * Math.min(1.22, yawComp);
    // Slightly deeper front-to-back (Z) to match real oval skull proportions
    this.headGroup.scale.set(scale, scale, scale * 1.14);

    if (!this.hasQuat) {
      this.smoothedQuat.copy(targetQuat);
      this.hasQuat = true;
    } else {
      this.smoothedQuat.slerp(targetQuat, 0.55);
    }

    this.headGroup.quaternion.copy(this.smoothedQuat);

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  public dispose() {
    this.renderer.dispose();
  }
}
