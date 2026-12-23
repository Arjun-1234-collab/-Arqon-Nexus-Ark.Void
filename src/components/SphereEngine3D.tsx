import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  EnvironmentEngineState,
  InterfaceEngineState,
  SphereId,
} from '../theme/infinityEngine';

interface SphereEngine3DProps {
  kind: SphereId;
  envConfig: EnvironmentEngineState;
  uiConfig: InterfaceEngineState;
  active: boolean;
  reducedMotion: boolean;
  isLightTheme: boolean;
  onSelect: () => void;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(renderer)) return true;
    }
    const base = String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software/i.test(base);
  } catch {
    return false;
  }
}

const HOLO_RIM_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HOLO_RIM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpectrum;
  uniform float uGlow;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocal;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(0.0, dot(n, v)), 2.8);
    float wave = 0.5 + 0.5 * sin(vLocal.y * 5.0 + vLocal.x * 3.0 + uTime * 1.4);
    vec3 spectral = 0.5 + 0.5 * cos(6.28318 * (fresnel * 0.9 + wave * 0.35 + uTime * 0.08 + vec3(0.0, 0.33, 0.67)));
    vec3 baseCol = mix(uAccent, mix(uSecondary, spectral, uSpectrum), 0.55);
    float alpha = fresnel * (0.28 + uGlow * 0.58);
    gl_FragColor = vec4(baseCol * (1.1 + fresnel * 0.6), clamp(alpha, 0.0, 0.85));
  }
`;

export function SphereEngine3D({
  kind,
  envConfig,
  uiConfig,
  active,
  reducedMotion,
  isLightTheme,
  onSelect,
}: SphereEngine3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [dragging, setDragging] = useState(false);

  const envRef = useRef(envConfig);
  const uiRef = useRef(uiConfig);
  const activeRef = useRef(active);
  const reducedRef = useRef(reducedMotion);
  const lightRef = useRef(isLightTheme);
  envRef.current = envConfig;
  uiRef.current = uiConfig;
  activeRef.current = active;
  reducedRef.current = reducedMotion;
  lightRef.current = isLightTheme;

  const orbitRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    yaw: kind === 'environment' ? -0.35 : 0.42,
    pitch: 0.18,
    velYaw: 0,
    velPitch: 0,
    moved: false,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    const isSoftGl = detectSoftwareGl(renderer.getContext());
    renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(200, container.clientWidth || 320);
    const height = Math.max(200, container.clientHeight || 320);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0, 6.25);

    // Studio IBL reflections for realistic glass, chrome, crystal, titanium
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting rig
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.55);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(3.2, 3.6, 4.5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rimLight.position.set(-4.2, -1.6, -2.5);
    scene.add(rimLight);
    const accentPoint = new THREE.PointLight(0x10b981, 4.5, 12);
    accentPoint.position.set(0, 0.2, 2.4);
    scene.add(accentPoint);

    // Root orbital group
    const root = new THREE.Group();
    scene.add(root);

    // Reusable geometries & disposables tracker
    const disposables: { dispose: () => void }[] = [];

    // Primary hero sphere: smooth indexed SphereGeometry for silky liquid-glass optics
    const sphereSeg = isSoftGl ? 36 : 72;
    const sphereGeo = new THREE.SphereGeometry(1.16, sphereSeg, Math.round(sphereSeg * 0.72));
    const basePositions = new Float32Array(sphereGeo.attributes.position.array);
    disposables.push(sphereGeo);

    const facetGeo = new THREE.IcosahedronGeometry(1.22, 1);
    const toroidGeo = new THREE.TorusKnotGeometry(0.76, 0.26, isSoftGl ? 64 : 128, isSoftGl ? 14 : 24);
    disposables.push(facetGeo, toroidGeo);

    const mainMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#13244a'),
      metalness: kind === 'environment' ? 0.35 : 0.65,
      roughness: kind === 'environment' ? 0.12 : 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      iridescence: 0.65,
      iridescenceIOR: 1.45,
      iridescenceThicknessMinimum: 120,
      iridescenceThicknessMaximum: 620,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.45,
      sheen: 0.4,
      sheenRoughness: 0.3,
    });
    disposables.push(mainMat);

    const mainMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> = new THREE.Mesh(
      sphereGeo as THREE.BufferGeometry,
      mainMat,
    );
    root.add(mainMesh);

    // Inner energy / lattice core
    const innerCoreGeo =
      kind === 'environment'
        ? new THREE.SphereGeometry(0.56, isSoftGl ? 16 : 32, isSoftGl ? 16 : 32)
        : new THREE.OctahedronGeometry(0.66, 2);
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#10b981'),
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.5,
      wireframe: kind === 'interface',
      transparent: true,
      opacity: kind === 'interface' ? 0.72 : 0.58,
    });
    disposables.push(innerCoreGeo, innerCoreMat);
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    root.add(innerCore);

    // Interface Sphere gets suspended miniature UI glass planes orbiting inside & around
    const uiPlanesGroup = new THREE.Group();
    const uiPlaneMats: THREE.MeshPhysicalMaterial[] = [];
    if (kind === 'interface') {
      const planeGeo = new THREE.BoxGeometry(0.72, 0.44, 0.032);
      const edgeGeo = new THREE.EdgesGeometry(planeGeo);
      disposables.push(planeGeo, edgeGeo);

      const configs = [
        { pos: [0.0, 0.16, 1.38], rot: [-0.08, 0.0, 0.0] },
        { pos: [-1.18, -0.18, 0.56], rot: [0.1, 0.92, -0.05] },
        { pos: [1.14, 0.06, 0.58], rot: [-0.06, -0.95, 0.04] },
        { pos: [0.0, -0.58, 1.05], rot: [0.35, 0.0, 0.0] },
      ];
      configs.forEach((cfg, idx) => {
        const pm = new THREE.MeshPhysicalMaterial({
          color: idx === 0 ? new THREE.Color('#182433') : new THREE.Color('#0f1722'),
          metalness: 0.22,
          roughness: 0.14,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.68,
          envMapIntensity: 1.3,
        });
        const em = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.58,
        });
        uiPlaneMats.push(pm);
        disposables.push(pm, em);
        const card = new THREE.Mesh(planeGeo, pm);
        card.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        card.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
        const edges = new THREE.LineSegments(edgeGeo, em);
        card.add(edges);
        if (idx === 0) card.scale.set(1.15, 0.88, 1);
        uiPlanesGroup.add(card);
      });
      root.add(uiPlanesGroup);
    }

    // Fresnel holographic aura shell
    const auraGeo = new THREE.SphereGeometry(1.36, sphereSeg, sphereSeg);
    const auraMat = new THREE.ShaderMaterial({
      vertexShader: HOLO_RIM_VERT,
      fragmentShader: HOLO_RIM_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSpectrum: { value: 0.5 },
        uGlow: { value: 0.7 },
        uPrimary: { value: new THREE.Color('#0e1b2f') },
        uSecondary: { value: new THREE.Color('#2d1c4d') },
        uAccent: { value: new THREE.Color('#10b981') },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    disposables.push(auraGeo, auraMat);
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    root.add(auraMesh);

    // Subtle orbiting metallic rings (up to 6 for Environment Sphere, 3 for Interface)
    const maxRings = kind === 'environment' ? 6 : 3;
    const rings: THREE.Mesh[] = [];
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xd1fae5,
      metalness: 0.92,
      roughness: 0.16,
      transparent: true,
      opacity: 0.52,
    });
    disposables.push(ringMat);
    for (let i = 0; i < maxRings; i++) {
      const rGeo = new THREE.TorusGeometry(1.48 + i * 0.115, 0.0085, 8, isSoftGl ? 56 : 96);
      disposables.push(rGeo);
      const r = new THREE.Mesh(rGeo, ringMat);
      r.rotation.x = Math.PI * 0.36 + i * 0.34;
      r.rotation.y = i * 0.55;
      root.add(r);
      rings.push(r);
    }

    // Orbiting luminous micro-particles
    const ptCount = isSoftGl ? 70 : 180;
    const ptGeo = new THREE.BufferGeometry();
    const ptPos = new Float32Array(ptCount * 3);
    for (let i = 0; i < ptCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 1.48 + Math.random() * 0.88;
      ptPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      ptPos[i * 3 + 1] = rad * Math.cos(phi);
      ptPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
    const ptMat = new THREE.PointsMaterial({
      size: 0.048,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(ptGeo, ptMat);
    const points = new THREE.Points(ptGeo, ptMat);
    root.add(points);

    // Track deformation attribute safely
    const posAttr = sphereGeo.attributes.position as THREE.BufferAttribute;
    const primaryCol = new THREE.Color();
    const secondaryCol = new THREE.Color();
    const accentCol = new THREE.Color();

    let rafId = 0;
    let softTimer = 0;
    let disposed = false;
    let startTime = performance.now();
    let lastTime = startTime;

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(180, container.clientWidth || 320);
      const h = Math.max(180, container.clientHeight || 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftGl) {
        softTimer = window.setTimeout(() => {
          rafId = requestAnimationFrame(animate);
        }, 85);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };

    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;
      const env = envRef.current;
      const ui = uiRef.current;
      const isActive = activeRef.current;
      const isReduced = reducedRef.current || ui.reducedMotion;
      const isLight = lightRef.current;

      primaryCol.set(env.primaryColor);
      secondaryCol.set(env.secondaryColor);
      accentCol.set(env.accentColor);

      // Keep sphere surface material 100% reactive to its engine
      if (kind === 'environment') {
        const targetGeo =
          env.liquidShape === 'facet'
            ? facetGeo
            : env.liquidShape === 'toroid'
              ? toroidGeo
              : sphereGeo;
        if (mainMesh.geometry !== targetGeo) mainMesh.geometry = targetGeo;

        // Organic liquid vertex displacement reflecting all 10 shape families
        if (mainMesh.geometry === sphereGeo && !isReduced) {
          const deform =
            env.liquidShape === 'sphere'
              ? env.liquidDeformation * 0.035
              : env.liquidDeformation * 0.145 * Math.max(0.2, env.morphIntensity);
          const speed = env.fluidSpeed * 1.15;
          const smoothness = 1.65 + (1 - env.liquidSmoothness) * 2.2;
          const lobes = env.lobeCount;
          const lobeAmp = 0.55 + env.lobeIntensity * 0.9;
          const asym = (1 - env.symmetry) * env.surfaceIrregularity;
          const arr = posAttr.array as Float32Array;
          for (let i = 0; i < arr.length; i += 3) {
            const bx = basePositions[i];
            const by = basePositions[i + 1];
            const bz = basePositions[i + 2];
            const theta = Math.atan2(bz, bx);
            let n = 0;
            if (env.liquidShape === 'multi-lobed') {
              n = Math.cos(theta * lobes + t * speed * 0.5) * Math.sin(by * 3.1) * lobeAmp;
            } else if (env.liquidShape === 'cellular') {
              n = -Math.abs(Math.sin(bx * 4.2 + t * speed * 0.4) * Math.sin(by * 4.2) * Math.sin(bz * 4.2)) * 1.45 + 0.4;
            } else if (env.liquidShape === 'sculptural') {
              n = Math.sin(by * 4.0 + theta * 2.0 - t * speed * 0.45) * 0.95 + Math.abs(Math.cos(bx * 3.0 - bz * 3.0)) * 0.45;
            } else if (env.liquidShape === 'nebula') {
              n = Math.sin(bx * smoothness + t * speed) * 0.8 + Math.cos(by * 3.2 - bz * 2.4 + t * speed * 0.7) * 0.9;
            } else if (env.liquidShape === 'asymmetric') {
              n = (bx * 0.6 + by * 0.4) * (0.8 + asym) + Math.sin(bz * 3.8 + t * speed * 0.8) * 0.65;
            } else if (env.liquidShape === 'procedural') {
              n = Math.sin(theta * lobes + by * 2.6 + t * speed * 0.7) * Math.cos(bx * smoothness - bz * smoothness * 0.7) * lobeAmp;
            } else {
              n =
                Math.sin(bx * smoothness + t * speed) *
                  Math.cos(by * smoothness - t * speed * 0.8) +
                Math.sin(bz * smoothness * 1.2 + t * speed * 0.65) * 0.5;
            }
            const scale = 1 + n * deform * 0.35;
            arr[i] = bx * scale;
            arr[i + 1] = by * scale;
            arr[i + 2] = bz * scale;
          }
          posAttr.needsUpdate = true;
          sphereGeo.computeVertexNormals();
        }

        mainMat.color.lerp(
          primaryCol.clone().lerp(secondaryCol, 0.45).lerp(accentCol, isLight ? 0.18 : 0.12),
          0.14,
        );
        mainMat.roughness = THREE.MathUtils.lerp(mainMat.roughness, env.roughness, 0.15);
        mainMat.metalness = THREE.MathUtils.lerp(mainMat.metalness, env.metalness, 0.15);
        mainMat.iridescence = THREE.MathUtils.lerp(
          mainMat.iridescence,
          Math.max(env.iridescence, env.spectrumIntensity * 0.85),
          0.15,
        );
        mainMat.opacity = THREE.MathUtils.clamp(
          1.0 - env.glassTransparency * (env.materialPreset === 'chrome' || env.materialPreset === 'titanium' ? 0.12 : 0.42),
          0.42,
          0.98,
        );
        mainMat.envMapIntensity = env.envReflectionBoost * (0.7 + env.reflectionIntensity * 0.45);
        innerCoreMat.color.copy(accentCol);
        innerCoreMat.emissive.copy(accentCol);
        innerCoreMat.emissiveIntensity = 0.5 + env.atmosphericGlow * 0.9;

        rings.forEach((ring, i) => {
          ring.visible = i < env.ringCount;
          if (!isReduced) {
            ring.rotation.z += dt * env.orbitalSpeed * (0.28 + i * 0.08) * (i % 2 === 0 ? 1 : -1);
            ring.rotation.y += dt * env.orbitalSpeed * 0.12;
          }
          ring.scale.setScalar(
            env.orbitalGeometry === 'hyperbolic'
              ? 1 + Math.sin(i * 1.1) * 0.12
              : env.orbitalGeometry === 'minimal'
                ? 0.92
                : 1,
          );
        });
        ringMat.color.copy(accentCol).lerp(new THREE.Color('#ffffff'), 0.52);
        ringMat.opacity = 0.34 + env.reflectionStrength * 0.22;
        ptMat.color.copy(accentCol).lerp(new THREE.Color('#ffffff'), 0.35);
        ptMat.size = 0.032 + env.particleSize * 0.025;
        ptMat.opacity = 0.22 + env.particleQuantity * 0.65;
        points.visible = env.particleQuantity > 0.05;
        if (!isReduced) {
          points.rotation.y += dt * env.particleSpeed * 0.22;
        }
      } else {
        // Sphere 02 — Interface Engine reflects real UI panel material, depth, reflection, radius
        const isHolo = ui.panelMaterial === 'holographic';
        const isChrome = ui.panelMaterial === 'chrome';
        const isTitanium = ui.panelMaterial === 'titanium';
        const isCeramic = ui.panelMaterial === 'ceramic';
        const isFlat = ui.panelMaterial === 'flat';
        const isCrystal = ui.panelMaterial === 'crystal';

        mainMesh.geometry = isCrystal ? facetGeo : sphereGeo;
        mainMat.color.lerp(
          isLight
            ? new THREE.Color('#e8eef5').lerp(accentCol, isHolo ? 0.22 : 0.08)
            : isCeramic
              ? new THREE.Color('#1d2026')
              : isTitanium
                ? new THREE.Color('#2c3440')
                : isChrome
                  ? new THREE.Color('#6b7280')
                  : new THREE.Color('#111b2a').lerp(accentCol, isHolo ? 0.28 : 0.14),
          0.16,
        );
        mainMat.metalness = isChrome ? 0.98 : isTitanium ? 0.9 : isCeramic || isFlat ? 0.05 : 0.42;
        mainMat.roughness = isChrome
          ? 0.04
          : isCrystal
            ? 0.05
            : isTitanium
              ? 0.28
              : isCeramic
                ? 0.48
                : isFlat
                  ? 0.65
                  : THREE.MathUtils.clamp(ui.panelBlurPx / 48, 0.08, 0.52);
        mainMat.iridescence = isHolo ? 1.0 : isCrystal ? 0.72 : ui.panelReflection * 0.55;
        mainMat.opacity = isFlat
          ? 0.96
          : isChrome || isTitanium || isCeramic
            ? 0.92
            : THREE.MathUtils.clamp(ui.panelTransparency, 0.44, 0.95);
        mainMat.envMapIntensity = 0.7 + ui.panelReflection * 1.1;

        innerCoreMat.color.copy(accentCol);
        innerCoreMat.emissive.copy(accentCol);
        innerCoreMat.emissiveIntensity = 0.5 + ui.panelDepth * 0.7;

        uiPlanesGroup.children.forEach((child, idx) => {
          const mat = uiPlaneMats[idx];
          if (mat) {
            mat.color.lerp(
              isLight ? new THREE.Color('#f8fafc') : new THREE.Color('#0f1622'),
              0.15,
            );
            mat.opacity = THREE.MathUtils.clamp(ui.panelTransparency * 0.85, 0.36, 0.92);
            mat.roughness = isChrome ? 0.08 : isFlat ? 0.6 : 0.18;
            mat.metalness = isChrome || isTitanium ? 0.85 : 0.2;
            const edges = child.children[0] as THREE.LineSegments | undefined;
            if (edges && edges.material instanceof THREE.LineBasicMaterial) {
              edges.material.color.copy(accentCol);
              edges.material.opacity = 0.36 + ui.panelReflection * 0.5;
            }
          }
          if (!isReduced) {
            child.position.y += Math.sin(t * 1.2 + idx * 1.6) * 0.0008;
          }
        });

        if (!isReduced) {
          uiPlanesGroup.rotation.y += dt * (isActive ? 0.36 : 0.18) * ui.transitionSpeed;
        }
        rings.forEach((r, i) => {
          if (!isReduced) {
            r.rotation.z -= dt * (0.18 + i * 0.11) * ui.transitionSpeed * (i % 2 === 0 ? 1 : -1);
          }
        });
        ringMat.color.copy(accentCol).lerp(new THREE.Color('#ffffff'), 0.45);
        ptMat.color.copy(accentCol);
        if (!isReduced) points.rotation.y -= dt * 0.16 * ui.transitionSpeed;
      }

      // Light direction reflects System 06
      const az = (env.lightAzimuth * Math.PI) / 180;
      keyLight.position.set(Math.sin(az) * 5.2, 2.8 + env.cameraElevation * 2.2, Math.cos(az) * 5.2);
      keyLight.intensity = 1.4 + env.lightIntensity * 1.25;
      ambient.intensity = 0.35 + env.ambientIllumination * 0.42;
      accentPoint.color.copy(accentCol);
      accentPoint.intensity = (isActive ? 6.2 : 3.8) * (0.6 + env.atmosphericGlow * 0.6);

      // Fresnel rim shader updates
      auraMat.uniforms.uTime.value = isReduced ? 0 : t;
      auraMat.uniforms.uSpectrum.value =
        kind === 'environment'
          ? Math.max(env.spectrumIntensity, env.iridescence * 0.7)
          : ui.panelMaterial === 'holographic'
            ? 0.95
            : ui.panelReflection * 0.55;
      auraMat.uniforms.uGlow.value = (isActive ? 0.95 : 0.58) * (0.6 + env.atmosphericGlow * 0.4);
      auraMat.uniforms.uPrimary.value.copy(primaryCol);
      auraMat.uniforms.uSecondary.value.copy(secondaryCol);
      auraMat.uniforms.uAccent.value.copy(accentCol);

      // Smooth orbit damping & idle breathing
      const o = orbitRef.current;
      if (!o.dragging) {
        o.yaw += o.velYaw + (isReduced ? 0 : dt * (isActive ? 0.28 : 0.16) * (kind === 'environment' ? 1 : -1));
        o.pitch += o.velPitch;
        o.velYaw *= 0.92;
        o.velPitch *= 0.92;
        o.pitch = THREE.MathUtils.clamp(o.pitch, -0.75, 0.85);
      }
      root.rotation.y = o.yaw;
      root.rotation.x = o.pitch;
      const pulse = isReduced ? 1 : 1 + Math.sin(t * 1.8) * (isActive ? 0.025 : 0.012);
      const targetScale = isActive ? 1.04 : 0.97;
      root.scale.lerp(new THREE.Vector3(targetScale * pulse, targetScale * pulse, targetScale * pulse), 0.1);
      if (!isReduced) {
        innerCore.rotation.y -= dt * 0.55;
        innerCore.rotation.x += dt * 0.28;
      }

      renderer.render(scene, camera);
      scheduleNext();
    };

    scheduleNext();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(softTimer);
      resizeObserver.disconnect();
      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [kind]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    orbitRef.current.dragging = true;
    orbitRef.current.moved = false;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = orbitRef.current;
    if (!o.dragging) return;
    const dx = e.clientX - o.lastX;
    const dy = e.clientY - o.lastY;
    if (Math.abs(dx) + Math.abs(dy) > 2) o.moved = true;
    o.yaw += dx * 0.0085;
    o.pitch = THREE.MathUtils.clamp(o.pitch + dy * 0.0065, -0.8, 0.85);
    o.velYaw = dx * 0.0022;
    o.velPitch = dy * 0.0018;
    o.lastX = e.clientX;
    o.lastY = e.clientY;
  };

  const handlePointerUp = () => {
    const wasClick = !orbitRef.current.moved;
    orbitRef.current.dragging = false;
    setDragging(false);
    if (wasClick) onSelect();
  };

  if (fallback) {
    return (
      <button
        type="button"
        onClick={onSelect}
        data-sphere-control={kind}
        className="relative flex h-full w-full items-center justify-center rounded-full border border-[var(--ark-border-strong)]"
        style={{
          background:
            kind === 'environment'
              ? `radial-gradient(circle at 34% 28%, ${envConfig.accentColor}66, ${envConfig.secondaryColor}cc 52%, ${envConfig.primaryColor} 100%)`
              : `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.45), ${envConfig.accentColor}44 48%, rgba(12,16,24,0.92) 100%)`,
          boxShadow: `0 0 64px -18px ${envConfig.accentColor}66`,
        }}
      >
        <span className="font-display text-xs tracking-[0.22em] text-[var(--ark-text)] uppercase">
          {kind === 'environment' ? 'Environment' : 'Interface'}
        </span>
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      data-sphere-control={kind}
      role="button"
      tabIndex={0}
      aria-label={
        kind === 'environment'
          ? 'Sphere 01 Environment Engine — drag to orbit, click to select'
          : 'Sphere 02 Interface Engine — drag to orbit, click to select'
      }
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative h-full w-full select-none focus:outline-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{ touchAction: 'none' }}
    />
  );
}
