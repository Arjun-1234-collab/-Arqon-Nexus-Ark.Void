import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { UNIVERSE_MODES, type UniverseModeId } from '../three/universeModes';
import {
  resolveUniverseMaterial,
  type ProceduralTextureKind,
} from '../three/materialPresets';
import {
  DEFAULT_ENV_STATE,
  envMaterialToPresetId,
  type EnvironmentEngineState,
} from '../theme/infinityEngine';
import type { MorphismId } from '../types/arkvoid';

interface ArkUniverse3DProps {
  mode: UniverseModeId;
  accentHex?: string;
  isLightTheme?: boolean;
  reducedMotion?: boolean;
  materialPresetId?: string;
  morphismId?: MorphismId;
  interactionEnergy?: number;
  envConfig?: EnvironmentEngineState;
  className?: string;
}

// Pre-allocated math helpers to keep the render loop allocation-free
const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();
const _matTargetColor = new THREE.Color();
const _primaryColor = new THREE.Color();
const _secondaryColor = new THREE.Color();
const _tmpVecA = new THREE.Vector3();

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.88)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createProceduralBumpTexture(kind: ProceduralTextureKind): THREE.CanvasTexture | null {
  if (kind === 'none') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (kind === 'brushed-anisotropic') {
    for (let y = 0; y < size; y++) {
      const shade = 108 + Math.floor(Math.sin(y * 0.7) * 16 + (Math.random() - 0.5) * 40);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (kind === 'mineral-grain') {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = 96 + Math.floor(Math.random() * 68);
      data[i] = n;
      data[i + 1] = n;
      data[i + 2] = n;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  } else if (kind === 'crystal-facet') {
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const shade = 92 + ((x * 7 + y * 13) % 88);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + step, y + (x % 64 === 0 ? 10 : 0));
        ctx.lineTo(x + step * 0.5, y + step);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (kind === 'organic-matte') {
    for (let i = 0; i < 42; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const r = 18 + Math.random() * 44;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const val = i % 2 === 0 ? 'rgba(210,210,210,0.2)' : 'rgba(60,60,60,0.2)';
      g.addColorStop(0, val);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'holographic-grid') {
    ctx.strokeStyle = 'rgba(235,235,235,0.45)';
    ctx.lineWidth = 1;
    for (let p = 0; p < size; p += 16) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function evalTorusKnotPoint(
  t: number,
  R: number,
  p: number,
  q: number,
  spread: number,
  target: THREE.Vector3,
) {
  const cosQt = Math.cos(q * t);
  const sinQt = Math.sin(q * t);
  const cosPt = Math.cos(p * t);
  const sinPt = Math.sin(p * t);
  const r = R * (0.72 + 0.28 * cosQt) * spread;
  target.set(r * cosPt, r * sinPt, R * 0.42 * sinQt * spread);
}

const NEBULA_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform float uNebulaDensity;
  uniform float uSpectrum;
  uniform float uGlow;
  uniform float uThemeMix; // 0 = cosmic-nebula, 1 = holo-prism, 2 = deep-void, 3 = aurora-field
  uniform float uLightMode;
  uniform float uShift;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.06 + vec3(0.17, -0.11, 0.23);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 p = d * 2.6 + vec3(uShift * 0.4, uTime * 0.025, -uTime * 0.018);

    float n1 = fbm(p);
    float n2 = fbm(p * 1.9 + vec3(n1 * 1.15, -uTime * 0.03, n1 * 0.65));
    float cloud = smoothstep(0.32, 0.92, n2) * uNebulaDensity;

    // Deep atmospheric base gradient
    vec3 voidBase = mix(uPrimary * 0.35, uPrimary * 0.08, clamp(abs(d.y) * 1.2, 0.0, 1.0));
    vec3 col = voidBase;

    // Cosmic Nebula dimensional clouds
    col += uSecondary * cloud * 0.56;
    col += uAccent * smoothstep(0.55, 0.95, n1 * n2 * 1.65) * uNebulaDensity * (0.34 + uGlow * 0.38);

    // Holo Prism iridescent spectral bands
    float holoMask = smoothstep(0.0, 1.0, 1.0 - abs(uThemeMix - 1.0));
    float prismBand = sin((d.x * 3.8 + d.y * 2.4 + n1 * 2.2) + uTime * 0.25 + uShift) * 0.5 + 0.5;
    vec3 spectral = 0.5 + 0.5 * cos(6.28318 * (prismBand * 0.85 + vec3(0.0, 0.33, 0.67)));
    float prismStrength = (uSpectrum * 0.42 + holoMask * 0.28) * smoothstep(0.28, 0.88, n2 + 0.25);
    col += spectral * prismStrength * (0.36 + uGlow * 0.32);

    // Aurora Field sweeping polar light curtains
    float auroraMask = smoothstep(0.0, 1.0, 1.0 - abs(uThemeMix - 3.0));
    float curtain = sin(d.x * 5.2 + n1 * 4.5 + uTime * 0.35) * 0.5 + 0.5;
    float bandY = exp(-pow((d.y - 0.14) * 3.4, 2.0));
    col += mix(uAccent, uSecondary * 1.8, curtain) * bandY * curtain * (auroraMask * 0.55 + uNebulaDensity * 0.12) * uGlow;

    // Center horizon glow framing the preserved 3D sculpture
    float centerGlow = exp(-length(d.xy) * 2.2) * (0.14 + uGlow * 0.28);
    col += mix(uAccent, spectral, uSpectrum * 0.45) * centerGlow * 0.45;

    if (uLightMode > 0.5) {
      vec3 lightBg = vec3(0.94, 0.96, 0.98);
      col = mix(lightBg, mix(lightBg, col + vec3(0.65), 0.28), 0.85);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAY_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float xFade = sin(vUv.x * 3.14159);
    xFade = pow(xFade, 2.4);
    float yFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
    float shimmer = 0.78 + 0.22 * sin(vUv.x * 18.0 + uTime * 0.7);
    gl_FragColor = vec4(uColor, xFade * yFade * shimmer * uOpacity);
  }
`;

/**
 * ARK.VOID Living Intelligence Core + Infinity Spatial Universe.
 * Strictly preserves the signature central 3D figure while dramatically
 * upgrading shaders, volumetric Cosmic Nebula / Holo Prism atmosphere,
 * twinkling multi-layer starfields, refractive crystal shards, volumetric
 * light rays, and silky tab-transition camera choreography.
 */
export function ArkUniverse3D({
  mode,
  accentHex = '#10b981',
  isLightTheme = false,
  reducedMotion = false,
  materialPresetId,
  morphismId,
  interactionEnergy = 0,
  envConfig,
  className = '',
}: ArkUniverse3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const resolvedEnv = envConfig ?? DEFAULT_ENV_STATE;
  const modeRef = useRef<UniverseModeId>(mode);
  const accentRef = useRef(accentHex);
  const lightRef = useRef(isLightTheme);
  const motionRef = useRef(reducedMotion);
  const energyRef = useRef(interactionEnergy);
  const envRef = useRef<EnvironmentEngineState>(resolvedEnv);
  const materialRef = useRef(
    resolveUniverseMaterial(
      materialPresetId ?? envMaterialToPresetId(resolvedEnv.materialPreset),
      morphismId,
    ),
  );
  const triggerRedrawRef = useRef<(() => void) | null>(null);
  const tabImpulseRef = useRef(0);
  const prevModeRef = useRef<UniverseModeId>(mode);

  if (prevModeRef.current !== mode) {
    prevModeRef.current = mode;
    tabImpulseRef.current = 1.0;
  }

  modeRef.current = mode;
  accentRef.current = resolvedEnv.accentColor || accentHex;
  lightRef.current = isLightTheme;
  motionRef.current = reducedMotion;
  energyRef.current = interactionEnergy;
  envRef.current = resolvedEnv;
  materialRef.current = resolveUniverseMaterial(
    envConfig ? envMaterialToPresetId(resolvedEnv.materialPreset) : materialPresetId,
    morphismId,
  );

  useEffect(() => {
    if (reducedMotion) {
      triggerRedrawRef.current?.();
    }
  }, [materialPresetId, morphismId, accentHex, isLightTheme, mode, reducedMotion, envConfig]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // Inform CSS so real GPU browsers get true live backdrop blur while software GL stays ultra-responsive
    document.documentElement.setAttribute('data-soft-gl', isSoftwareGl ? 'true' : 'false');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(lightRef.current ? 0xf2f4f7 : 0x050608, 0.028);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.032).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const initialAspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    const getAspectFit = (aspect: number) =>
      aspect < 1 ? Math.max(0.46, Math.min(1, aspect * 1.05)) : 1;
    const initialCfg = UNIVERSE_MODES[modeRef.current];
    const initialEnv = envRef.current;

    const camera = new THREE.PerspectiveCamera(initialEnv.cameraFov, initialAspect, 0.1, 90);
    camera.position.set(initialCfg.camera[0], initialCfg.camera[1], initialCfg.camera[2]);

    // Balanced warm/cool studio lighting + controlled accent rim
    const hemi = new THREE.HemisphereLight(0xdce7f5, 0x090c10, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.6);
    keyLight.position.set(5.5, 6.2, 5.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9fb8d4, 1.25);
    fillLight.position.set(-5.0, 2.4, 3.8);
    scene.add(fillLight);

    const initialAccent = new THREE.Color(accentRef.current);
    const rimLight = new THREE.DirectionalLight(initialAccent, 3.2);
    rimLight.position.set(-4.2, -2.5, -4.5);
    scene.add(rimLight);

    const internalPulseLight = new THREE.PointLight(initialAccent, 4.4, 8.5, 1.5);
    scene.add(internalPulseLight);

    const travellingKeyLight = new THREE.PointLight(0xffffff, 2.4, 12, 1.4);
    scene.add(travellingKeyLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const softParticleTex = track(createSoftParticleTexture());

    // -------------------------------------------------------------------------
    // 0. INFINITY VOLUMETRIC COSMIC NEBULA & HOLO PRISM SKY DOME
    // -------------------------------------------------------------------------
    const nebulaUniforms = {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(initialEnv.primaryColor) },
      uSecondary: { value: new THREE.Color(initialEnv.secondaryColor) },
      uAccent: { value: initialAccent.clone() },
      uNebulaDensity: { value: initialEnv.nebulaDensity },
      uSpectrum: { value: initialEnv.spectrumIntensity },
      uGlow: { value: initialEnv.atmosphericGlow },
      uThemeMix: { value: 0 },
      uLightMode: { value: lightRef.current ? 1 : 0 },
      uShift: { value: 0 },
    };
    const nebulaGeo = track(new THREE.SphereGeometry(42, isSoftwareGl ? 24 : 40, isSoftwareGl ? 16 : 28));
    const nebulaMat = track(
      new THREE.ShaderMaterial({
        uniforms: nebulaUniforms,
        vertexShader: NEBULA_VERT,
        fragmentShader: NEBULA_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    const nebulaDome = new THREE.Mesh(nebulaGeo, nebulaMat);
    scene.add(nebulaDome);

    // Volumetric horizon light rays
    const rayGroup = new THREE.Group();
    scene.add(rayGroup);
    const rayUniforms = {
      uColor: { value: initialAccent.clone() },
      uOpacity: { value: 0.08 },
      uTime: { value: 0 },
    };
    const rayMat = track(
      new THREE.ShaderMaterial({
        uniforms: rayUniforms,
        vertexShader: RAY_VERT,
        fragmentShader: RAY_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const rayGeo = track(new THREE.PlaneGeometry(3.2, 13.5));
    const rayAngles = [-0.55, 0.08, 0.62];
    rayAngles.forEach((ang, idx) => {
      const m = new THREE.Mesh(rayGeo, rayMat);
      m.position.set((idx - 1) * 2.8, 1.4, -7.5 - idx * 0.6);
      m.rotation.z = ang;
      rayGroup.add(m);
    });

    // Root sculpture assembly (glides smoothly based on active mode)
    const sculptureRoot = new THREE.Group();
    sculptureRoot.position.set(
      initialCfg.coreOffset[0],
      initialCfg.coreOffset[1],
      initialCfg.coreOffset[2],
    );
    sculptureRoot.scale.setScalar(initialCfg.coreScale * getAspectFit(initialAspect));
    scene.add(sculptureRoot);

    const orbitRig = new THREE.Group();
    sculptureRoot.add(orbitRig);

    // -------------------------------------------------------------------------
    // 1. PRESERVED LIVING LIQUID-GLASS / METAL HEART (Enhanced multi-octave GLSL)
    // -------------------------------------------------------------------------
    const bumpTextureCache = new Map<ProceduralTextureKind, THREE.CanvasTexture | null>();
    const getBumpTexture = (kind: ProceduralTextureKind) => {
      if (bumpTextureCache.has(kind)) return bumpTextureCache.get(kind) ?? null;
      const tex = createProceduralBumpTexture(kind);
      if (tex) track(tex);
      bumpTextureCache.set(kind, tex);
      return tex;
    };

    const initialMat = materialRef.current;
    const coreUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 0.085 },
      uAccent: { value: initialAccent.clone() },
      uSecondary: { value: new THREE.Color(initialEnv.secondaryColor) },
      uEmissiveBoost: { value: initialMat.heartEmissiveBoost },
      uSpectrum: { value: initialEnv.spectrumIntensity },
      uSmooth: { value: initialEnv.liquidSmoothness },
      uShapeId: { value: 1 }, // 0=sphere,1=blob,2=multi-lobed,3=sculptural,4=facet,5=cellular,6=nebula,7=toroid,8=asymmetric,9=procedural
      uLobeCount: { value: initialEnv.lobeCount },
      uLobeIntensity: { value: initialEnv.lobeIntensity },
      uIrregularity: { value: initialEnv.surfaceIrregularity },
      uSymmetry: { value: initialEnv.symmetry },
      uMorphIntensity: { value: initialEnv.morphIntensity },
      uRippleOrigin: { value: new THREE.Vector3(0, 0, 1) },
      uRippleAge: { value: 10 },
      uRippleAmp: { value: 0 },
    };

    const liquidMetalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initialMat.heartColor),
        metalness: initialEnv.metalness,
        roughness: initialEnv.roughness,
        clearcoat: initialMat.heartClearcoat,
        clearcoatRoughness: initialMat.heartClearcoatRoughness,
        transmission: isSoftwareGl ? 0 : initialMat.heartTransmission,
        transparent: true,
        opacity: isSoftwareGl ? Math.max(0.62, initialMat.heartOpacity) : initialMat.heartOpacity,
        ior: initialMat.heartIor,
        iridescence: initialEnv.iridescence,
        iridescenceIOR: 1.72,
        sheen: initialMat.heartSheen,
        sheenRoughness: 0.45,
        envMapIntensity: initialEnv.envReflectionBoost * 1.25,
        bumpMap: getBumpTexture(initialMat.textureKind),
        bumpScale: initialMat.bumpScale,
      }),
    );

    liquidMetalMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = coreUniforms.uTime;
      shader.uniforms.uWaveAmp = coreUniforms.uWaveAmp;
      shader.uniforms.uAccent = coreUniforms.uAccent;
      shader.uniforms.uSecondary = coreUniforms.uSecondary;
      shader.uniforms.uEmissiveBoost = coreUniforms.uEmissiveBoost;
      shader.uniforms.uSpectrum = coreUniforms.uSpectrum;
      shader.uniforms.uSmooth = coreUniforms.uSmooth;
      shader.uniforms.uShapeId = coreUniforms.uShapeId;
      shader.uniforms.uLobeCount = coreUniforms.uLobeCount;
      shader.uniforms.uLobeIntensity = coreUniforms.uLobeIntensity;
      shader.uniforms.uIrregularity = coreUniforms.uIrregularity;
      shader.uniforms.uSymmetry = coreUniforms.uSymmetry;
      shader.uniforms.uMorphIntensity = coreUniforms.uMorphIntensity;
      shader.uniforms.uRippleOrigin = coreUniforms.uRippleOrigin;
      shader.uniforms.uRippleAge = coreUniforms.uRippleAge;
      shader.uniforms.uRippleAmp = coreUniforms.uRippleAmp;

      shader.vertexShader =
        'uniform float uTime;\nuniform float uWaveAmp;\nuniform float uSmooth;\nuniform float uShapeId;\nuniform float uLobeCount;\nuniform float uLobeIntensity;\nuniform float uIrregularity;\nuniform float uSymmetry;\nuniform float uMorphIntensity;\nuniform vec3 uRippleOrigin;\nuniform float uRippleAge;\nuniform float uRippleAmp;\nvarying float vLiquidRidge;\nvarying vec3 vLocalDir;\n' +
        shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 nPos = normalize(position);
        // Apply symmetry folding gently toward positive axes
        vec3 symPos = mix(nPos, abs(nPos), uSymmetry * 0.48);
        float freq = mix(5.8, 2.5, uSmooth);
        float asym = (1.0 - uSymmetry) * uIrregularity;
        float theta = atan(nPos.z, nPos.x);
        float phi = acos(clamp(nPos.y, -1.0, 1.0));

        // Base organic harmonic flow
        float w1 = sin(symPos.x * freq + uTime * 0.95) * cos(symPos.y * (freq * 0.92) - uTime * 0.72);
        float w2 = sin(symPos.z * (freq * 1.15) + uTime * 0.85 + symPos.x * 1.45) * 0.62;
        float w3 = cos((symPos.x + symPos.y - symPos.z) * (freq * 1.4) - uTime * 1.25) * 0.28;
        float blobField = (w1 + w2 + w3);

        // 10 distinct real-3D shape family displacement fields
        float sphereField = sin(phi * 2.0 + uTime * 0.7) * 0.14;
        float lobeField = cos(theta * uLobeCount + uTime * 0.45) * sin(phi * max(2.0, uLobeCount * 0.5)) * (0.7 + uLobeIntensity * 1.35);
        float sculptField = sin(nPos.y * 5.2 + theta * 2.0 - uTime * 0.55) * 0.9 + abs(cos(nPos.x * 3.4 - nPos.z * 3.4)) * 0.48;
        float facetField = floor(abs(sin(symPos.x * 4.5) * sin(symPos.y * 4.5) * sin(symPos.z * 4.5)) * 6.0) / 3.0 - 0.35;
        float cellA = sin(symPos.x * 6.2 + uTime * 0.35) * sin(symPos.y * 6.2 - uTime * 0.28) * sin(symPos.z * 6.2 + uTime * 0.31);
        float cellField = -abs(cellA) * 1.65 + 0.45;
        float nebulaField = blobField * 0.85 + sin(nPos.y * 3.8 + nPos.x * 4.2 + uTime * 0.65) * 0.75 + cos(theta * 3.0 - uTime * 0.4) * 0.42;
        float toroidPinch = cos(theta * 3.0 + uTime * 0.72) * 0.52 - pow(abs(nPos.y), 1.8) * 1.45 + 0.38;
        float asymField = (nPos.x * 0.65 + nPos.y * 0.45) * (0.75 + uIrregularity * 0.9) + blobField * 0.65 + sin(nPos.z * 4.5 + uTime * 0.9) * 0.45;
        float procField = sin(theta * uLobeCount + phi * 3.0 + uTime * 0.7) * cos(symPos.x * freq - symPos.z * freq * 0.8 + uTime * 0.5) * (0.85 + uLobeIntensity * 0.9) + w3 * 1.1;

        float shapeField =
          blobField * max(0.0, 1.0 - abs(uShapeId - 1.0)) +
          sphereField * max(0.0, 1.0 - abs(uShapeId - 0.0)) +
          lobeField * max(0.0, 1.0 - abs(uShapeId - 2.0)) +
          sculptField * max(0.0, 1.0 - abs(uShapeId - 3.0)) +
          facetField * max(0.0, 1.0 - abs(uShapeId - 4.0)) +
          cellField * max(0.0, 1.0 - abs(uShapeId - 5.0)) +
          nebulaField * max(0.0, 1.0 - abs(uShapeId - 6.0)) +
          toroidPinch * max(0.0, 1.0 - abs(uShapeId - 7.0)) +
          asymField * max(0.0, 1.0 - abs(uShapeId - 8.0)) +
          procField * max(0.0, 1.0 - abs(uShapeId - 9.0));

        float irregNoise = sin(nPos.x * 9.3 + nPos.z * 7.1 + uTime * 0.4) * asym * 0.75;
        float baseDisp = (shapeField + irregNoise) * uWaveAmp * max(0.0, uMorphIntensity);

        // Live 3D surface ripple impulse radiating from pointer click/tap
        float ripDist = length(nPos - normalize(uRippleOrigin));
        float ripWave = sin(ripDist * 18.0 - uRippleAge * 8.5) * exp(-ripDist * 2.1 - uRippleAge * 1.65) * uRippleAmp;

        float disp = baseDisp + ripWave;
        vLiquidRidge = smoothstep(0.12, 0.88, shapeField * 0.52 + 0.4 + abs(ripWave) * 2.8);
        vLocalDir = nPos;
        transformed += normal * disp;
        `,
      );

      shader.fragmentShader =
        'uniform vec3 uAccent;\nuniform vec3 uSecondary;\nuniform float uEmissiveBoost;\nuniform float uSpectrum;\nuniform float uTime;\nvarying float vLiquidRidge;\nvarying vec3 vLocalDir;\n' +
        shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        vec3 holoHue = 0.5 + 0.5 * cos(6.28318 * (vLiquidRidge * 0.8 + vLocalDir.y * 0.4 + uTime * 0.08 + vec3(0.0, 0.33, 0.67)));
        vec3 ridgeTint = mix(uAccent, mix(uSecondary * 1.5, holoHue, uSpectrum), clamp(uSpectrum * 0.85, 0.0, 0.92));
        totalEmissiveRadiance += ridgeTint * (vLiquidRidge * uEmissiveBoost);
        `,
      );
    };

    const heartGeo = track(new THREE.IcosahedronGeometry(0.96, isSoftwareGl ? 4 : 6));
    const heartMesh = new THREE.Mesh(heartGeo, liquidMetalMat);
    orbitRig.add(heartMesh);

    // Subtle complementary outer orbital hairline halo framing the preserved figure
    const haloArcGeo = track(new THREE.TorusGeometry(2.96, 0.006, 8, 160, Math.PI * 1.25));
    const haloArcMat = track(
      new THREE.MeshBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.28,
      }),
    );
    const haloArc = new THREE.Mesh(haloArcGeo, haloArcMat);
    haloArc.rotation.x = Math.PI / 2.45;
    haloArc.rotation.y = 0.28;
    orbitRig.add(haloArc);

    // Subtle luminous inner seed inside the translucent veil
    const innerSeedMat = track(
      new THREE.MeshBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.46,
      }),
    );
    const innerSeedGeo = track(new THREE.OctahedronGeometry(0.55, 1));
    const innerSeed = new THREE.Mesh(innerSeedGeo, innerSeedMat);
    orbitRig.add(innerSeed);

    // -------------------------------------------------------------------------
    // 2. TRANSLUCENT SMOKED CRYSTAL SHELL
    // -------------------------------------------------------------------------
    const crystalGroup = new THREE.Group();
    orbitRig.add(crystalGroup);

    const crystalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0d1318,
        metalness: 0.14,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        ior: 1.72,
        thickness: 1.4,
        iridescence: 0.45,
        iridescenceIOR: 1.6,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.26 : 0.68,
        depthWrite: false,
        envMapIntensity: 1.75,
      }),
    );

    const crystalGeo = track(new THREE.IcosahedronGeometry(1.28, 1));
    const crystalShell = new THREE.Mesh(crystalGeo, crystalMat);
    crystalShell.renderOrder = 2;
    crystalGroup.add(crystalShell);

    const crystalEdgeGeo = track(new THREE.EdgesGeometry(crystalGeo));
    const crystalEdgeMat = track(
      new THREE.LineBasicMaterial({
        color: 0xd7e2ec,
        transparent: true,
        opacity: 0.28,
      }),
    );
    const crystalEdges = new THREE.LineSegments(crystalEdgeGeo, crystalEdgeMat);
    crystalGroup.add(crystalEdges);

    // -------------------------------------------------------------------------
    // 3. INTERCONNECTED LIQUID-TITANIUM RIBBON SCULPTURE (Preserved Silhouette)
    // -------------------------------------------------------------------------
    const brushedTitaniumMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x9aa4b0,
        metalness: 0.94,
        roughness: 0.2,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.55,
      }),
    );

    const darkAlloyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x161b21,
        metalness: 0.88,
        roughness: 0.26,
        clearcoat: 0.55,
      }),
    );

    const primaryRibbonGeo = track(
      new THREE.TorusKnotGeometry(1.66, 0.028, isSoftwareGl ? 160 : 280, isSoftwareGl ? 14 : 20, 2, 3),
    );
    const primaryRibbon = new THREE.Mesh(primaryRibbonGeo, brushedTitaniumMat);
    orbitRig.add(primaryRibbon);

    // -------------------------------------------------------------------------
    // 4. EMERALD / ACCENT INFORMATION STREAM CONDUIT
    // -------------------------------------------------------------------------
    const streamGroup = new THREE.Group();
    orbitRig.add(streamGroup);

    const streamMat = track(
      new THREE.MeshStandardMaterial({
        color: initialAccent,
        emissive: initialAccent,
        emissiveIntensity: 0.78,
        roughness: 0.18,
        metalness: 0.52,
        transparent: true,
        opacity: 0.82,
      }),
    );
    const streamGeo = track(
      new THREE.TorusKnotGeometry(1.86, 0.011, isSoftwareGl ? 150 : 240, 10, 3, 2),
    );
    const streamRibbon = new THREE.Mesh(streamGeo, streamMat);
    streamGroup.add(streamRibbon);

    const streamThinMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe6edf5,
        emissive: initialAccent,
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.9,
        transparent: true,
        opacity: 0.62,
      }),
    );
    const streamThinGeo = track(
      new THREE.TorusKnotGeometry(1.74, 0.007, isSoftwareGl ? 130 : 200, 8, 2, 3),
    );
    const streamThin = new THREE.Mesh(streamThinGeo, streamThinMat);
    streamThin.rotation.z = Math.PI / 3;
    streamGroup.add(streamThin);

    // -------------------------------------------------------------------------
    // 5. TRAVELLING LIGHT BEACONS
    // -------------------------------------------------------------------------
    const beaconGeo = track(new THREE.SphereGeometry(0.026, 12, 12));
    const beaconMat = track(
      new THREE.MeshBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.94,
      }),
    );
    const beaconCount = 18;
    const beacons = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconCount);
    beacons.frustumCulled = false;
    streamGroup.add(beacons);

    // -------------------------------------------------------------------------
    // 6. MEMORY & GIMBAL RINGS (Supports live ringCount 1..6 & orbitalGeometry)
    // -------------------------------------------------------------------------
    const memoryGroup = new THREE.Group();
    orbitRig.add(memoryGroup);

    const ringGeoA = track(new THREE.TorusGeometry(2.14, 0.013, 14, 160));
    const ringA = new THREE.Mesh(ringGeoA, brushedTitaniumMat);
    ringA.rotation.x = Math.PI / 2.28;
    memoryGroup.add(ringA);

    const ringGeoB = track(new THREE.TorusGeometry(2.4, 0.009, 12, 160));
    const ringB = new THREE.Mesh(ringGeoB, darkAlloyMat);
    ringB.rotation.y = Math.PI / 3.4;
    ringB.rotation.x = Math.PI / 5.2;
    memoryGroup.add(ringB);

    const ringGeoC = track(new THREE.TorusGeometry(2.68, 0.007, 10, 160));
    const ringCMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.92,
        roughness: 0.22,
        transparent: true,
        opacity: 0.42,
      }),
    );
    const ringC = new THREE.Mesh(ringGeoC, ringCMat);
    ringC.rotation.x = Math.PI / 2.6;
    ringC.rotation.y = -Math.PI / 5;
    memoryGroup.add(ringC);

    // Extra dynamic orbital rings driven by System 08 Orbital Designer (up to 6 total)
    const extraRings: THREE.Mesh[] = [];
    [2.92, 3.22, 3.55].forEach((rad, i) => {
      const geo = track(new THREE.TorusGeometry(rad, 0.006, 8, 160));
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? ringCMat : streamThinMat);
      mesh.rotation.set(Math.PI / (2.1 + i * 0.45), i * 0.65, i * 0.3);
      memoryGroup.add(mesh);
      extraRings.push(mesh);
    });
    const controllableRings = [ringA, ringB, ringC, ...extraRings];

    const tickGeo = track(new THREE.BoxGeometry(0.016, 0.072, 0.024));
    const tickMat = track(
      new THREE.MeshStandardMaterial({
        color: initialAccent,
        emissive: initialAccent,
        emissiveIntensity: 0.42,
        metalness: 0.85,
        roughness: 0.22,
      }),
    );
    const tickCount = 36;
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, tickCount);
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * 2.16, Math.sin(a) * 2.16, 0);
      _dummy.rotation.set(0, 0, a - Math.PI / 2);
      _dummy.scale.setScalar(i % 9 === 0 ? 1.55 : i % 3 === 0 ? 1.0 : 0.55);
      _dummy.updateMatrix();
      ticks.setMatrixAt(i, _dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    ringA.add(ticks);

    // -------------------------------------------------------------------------
    // 7. VIDEO CINEMA ORBITAL ARCS
    // -------------------------------------------------------------------------
    const videoGroup = new THREE.Group();
    orbitRig.add(videoGroup);

    const arcGeo = track(new THREE.TorusGeometry(2.58, 0.014, 12, 88, Math.PI * 0.72));
    const arcMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9e3ee,
        metalness: 0.94,
        roughness: 0.2,
        transparent: true,
        opacity: 0.72,
      }),
    );
    const arc1 = new THREE.Mesh(arcGeo, arcMat);
    arc1.rotation.x = Math.PI / 2.1;
    videoGroup.add(arc1);

    const arc2 = new THREE.Mesh(arcGeo, arcMat);
    arc2.rotation.x = Math.PI / 2.1;
    arc2.rotation.z = Math.PI;
    videoGroup.add(arc2);

    // -------------------------------------------------------------------------
    // 8. AUDIO HARMONIC WAVE RINGS
    // -------------------------------------------------------------------------
    const waveGroup = new THREE.Group();
    orbitRig.add(waveGroup);

    const waveSegments = 128;
    const waveLines: Array<{
      line: THREE.LineLoop;
      geo: THREE.BufferGeometry;
      baseRadius: number;
      freq: number;
      phase: number;
    }> = [];

    const waveMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.62,
      }),
    );

    [1.62, 2.08, 2.52].forEach((radius, idx) => {
      const positions = new Float32Array(waveSegments * 3);
      for (let i = 0; i < waveSegments; i++) {
        const a = (i / waveSegments) * Math.PI * 2;
        positions[i * 3] = Math.cos(a) * radius;
        positions[i * 3 + 1] = 0;
        positions[i * 3 + 2] = Math.sin(a) * radius;
      }
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const line = new THREE.LineLoop(geo, waveMat);
      line.rotation.x = idx * 0.24 - 0.24;
      waveGroup.add(line);
      waveLines.push({ line, geo, baseRadius: radius, freq: 4 + idx * 2, phase: idx * 1.1 });
    });

    // -------------------------------------------------------------------------
    // 9. CODE PRECISION GEOMETRIC CAGE
    // -------------------------------------------------------------------------
    const precisionGroup = new THREE.Group();
    orbitRig.add(precisionGroup);

    const cageA = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(track(new THREE.OctahedronGeometry(1.72, 0)))),
      track(
        new THREE.LineBasicMaterial({
          color: initialAccent,
          transparent: true,
          opacity: 0.36,
        }),
      ),
    );
    precisionGroup.add(cageA);

    const cageB = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(2.05, 2.05, 2.05)))),
      track(
        new THREE.LineBasicMaterial({
          color: 0xdbe4ee,
          transparent: true,
          opacity: 0.16,
        }),
      ),
    );
    cageB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    precisionGroup.add(cageB);

    // -------------------------------------------------------------------------
    // 10. RESEARCH CONNECTED NODES & FILAMENTS
    // -------------------------------------------------------------------------
    const nodesGroup = new THREE.Group();
    orbitRig.add(nodesGroup);

    const nodeCount = 26;
    const nodeBaseDirs: THREE.Vector3[] = [];
    const nodeBaseRadii: number[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - (i / (nodeCount - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = 2.399963229728653 * i;
      nodeBaseDirs.push(new THREE.Vector3(Math.cos(theta) * r, y * 0.85, Math.sin(theta) * r).normalize());
      nodeBaseRadii.push(2.15 + (i % 4) * 0.28);
    }

    const nodeMeshGeo = track(new THREE.SphereGeometry(0.028, 12, 12));
    const nodeMeshMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe6eef6,
        emissive: initialAccent,
        emissiveIntensity: 0.42,
        metalness: 0.9,
        roughness: 0.2,
      }),
    );
    const nodesInstanced = new THREE.InstancedMesh(nodeMeshGeo, nodeMeshMat, nodeCount);
    nodesInstanced.frustumCulled = false;
    nodesGroup.add(nodesInstanced);

    const filamentPositions = new Float32Array(nodeCount * 2 * 3);
    const filamentGeo = track(new THREE.BufferGeometry());
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(filamentPositions, 3));
    const filamentMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.22,
      }),
    );
    const filaments = new THREE.LineSegments(filamentGeo, filamentMat);
    nodesGroup.add(filaments);

    // -------------------------------------------------------------------------
    // 11. MULTI-LAYER PARALLAX STARFIELD + AMBIENT DEPTH DUST
    // -------------------------------------------------------------------------
    const maxStars = isSoftwareGl ? 320 : 680;
    const starPositions = new Float32Array(maxStars * 3);
    const starColors = new Float32Array(maxStars * 3);
    for (let i = 0; i < maxStars; i++) {
      const radius = 10 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.cos(phi) * 0.78;
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 2.0;

      const tint = Math.random();
      if (tint < 0.35) {
        starColors[i * 3] = 0.78;
        starColors[i * 3 + 1] = 0.9;
        starColors[i * 3 + 2] = 1.0;
      } else if (tint < 0.6) {
        starColors[i * 3] = 0.85;
        starColors[i * 3 + 1] = 1.0;
        starColors[i * 3 + 2] = 0.94;
      } else {
        starColors[i * 3] = 0.96;
        starColors[i * 3 + 1] = 0.9;
        starColors[i * 3 + 2] = 1.0;
      }
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = track(
      new THREE.PointsMaterial({
        size: 0.14,
        map: softParticleTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    const dustCount = isSoftwareGl ? 180 : 280;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const radius = 3.0 + Math.random() * 7.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      dustPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      dustPositions[i * 3 + 1] = radius * Math.cos(phi) * 0.7;
      dustPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 0.5;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = track(
      new THREE.PointsMaterial({
        color: 0xc8d4e2,
        map: softParticleTex,
        size: 0.055,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // -------------------------------------------------------------------------
    // 11b. LIVING BACKGROUND: PERSPECTIVE GRID, FLOWING WAVES & PARTICLE LINKS
    // -------------------------------------------------------------------------
    const customGridGroup = new THREE.Group();
    scene.add(customGridGroup);

    const gridSpan = 28;
    const gridSteps = isSoftwareGl ? 22 : 34;
    const gridStepSize = gridSpan / gridSteps;
    const gridLineCount = (gridSteps + 1) * 2;
    const gridPositions = new Float32Array(gridLineCount * 2 * 3);
    let gp = 0;
    for (let i = 0; i <= gridSteps; i++) {
      const offset = -gridSpan / 2 + i * gridStepSize;
      // Horizontal lines (along X)
      gridPositions[gp++] = -gridSpan / 2;
      gridPositions[gp++] = 0;
      gridPositions[gp++] = offset;
      gridPositions[gp++] = gridSpan / 2;
      gridPositions[gp++] = 0;
      gridPositions[gp++] = offset;
      // Depth lines (along Z)
      gridPositions[gp++] = offset;
      gridPositions[gp++] = 0;
      gridPositions[gp++] = -gridSpan / 2;
      gridPositions[gp++] = offset;
      gridPositions[gp++] = 0;
      gridPositions[gp++] = gridSpan / 2;
    }
    const gridGeo = track(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.BufferAttribute(gridPositions, 3));
    const gridFloorMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    const gridFloor = new THREE.LineSegments(gridGeo, gridFloorMat);
    gridFloor.position.set(0, -2.55, -5.5);
    customGridGroup.add(gridFloor);

    const gridCeilingMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      }),
    );
    const gridCeiling = new THREE.LineSegments(gridGeo, gridCeilingMat);
    gridCeiling.position.set(0, 3.65, -7.5);
    customGridGroup.add(gridCeiling);

    // Flowing pointer-reactive multi-layer wave ribbons
    const bgWaveGroup = new THREE.Group();
    scene.add(bgWaveGroup);
    const bgWaveCount = 5;
    const bgWaveSegs = isSoftwareGl ? 42 : 68;
    const bgWaves: Array<{
      line: THREE.Line;
      geo: THREE.BufferGeometry;
      mat: THREE.LineBasicMaterial;
      yBase: number;
      zBase: number;
      freq: number;
      phase: number;
      ampScale: number;
    }> = [];
    for (let w = 0; w < bgWaveCount; w++) {
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((bgWaveSegs + 1) * 3), 3));
      const mat = track(
        new THREE.LineBasicMaterial({
          color: w % 2 === 0 ? initialAccent : 0x818cf8,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const line = new THREE.Line(geo, mat);
      bgWaveGroup.add(line);
      bgWaves.push({
        line,
        geo,
        mat,
        yBase: -2.0 + w * 0.92,
        zBase: -4.2 - w * 1.15,
        freq: 0.42 + w * 0.09,
        phase: w * 1.25,
        ampScale: 0.65 + (w % 3) * 0.25,
      });
    }

    // Spatial particle connecting filaments (lightweight constellation web)
    const linkNodeCount = isSoftwareGl ? 28 : 48;
    const maxLinkSegments = isSoftwareGl ? 56 : 120;
    const linkNodeSeeds = Array.from({ length: linkNodeCount }, (_, i) => ({
      rx: 3.6 + (i % 5) * 1.25,
      ry: 2.2 + (i % 3) * 0.95,
      rz: 2.8 + (i % 4) * 1.15,
      phase: (i / linkNodeCount) * Math.PI * 2,
      speed: 0.08 + (i % 4) * 0.035,
      tilt: ((i % 7) - 3) * 0.18,
    }));
    const linkNodeCoords = new Float32Array(linkNodeCount * 3);
    const linkLinePositions = new Float32Array(maxLinkSegments * 2 * 3);
    const linkGeo = track(new THREE.BufferGeometry());
    linkGeo.setAttribute('position', new THREE.BufferAttribute(linkLinePositions, 3));
    const linkMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const particleLinksLines = new THREE.LineSegments(linkGeo, linkMat);
    particleLinksLines.visible = false;
    scene.add(particleLinksLines);

    // -------------------------------------------------------------------------
    // 12. SURROUNDING SPATIAL 3D ENVIRONMENT + REFRACTIVE PRISM SHARDS
    // -------------------------------------------------------------------------
    const spatialEnvGroup = new THREE.Group();
    scene.add(spatialEnvGroup);

    const outerHorizonMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x9aa9b8,
        transparent: true,
        opacity: 0.1,
      }),
    );
    const horizonRingA = new THREE.Mesh(
      track(new THREE.TorusGeometry(4.55, 0.008, 6, 160)),
      outerHorizonMat,
    );
    horizonRingA.rotation.x = Math.PI / 2.08;
    horizonRingA.position.y = -0.35;
    spatialEnvGroup.add(horizonRingA);

    const horizonRingB = new THREE.Mesh(
      track(new THREE.TorusGeometry(5.65, 0.006, 6, 160)),
      outerHorizonMat,
    );
    horizonRingB.rotation.x = Math.PI / 2.03;
    horizonRingB.position.y = -0.6;
    spatialEnvGroup.add(horizonRingB);

    const horizonArcMat = track(
      new THREE.MeshBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.16,
      }),
    );
    const horizonArc = new THREE.Mesh(
      track(new THREE.TorusGeometry(4.15, 0.009, 6, 128, Math.PI * 0.58)),
      horizonArcMat,
    );
    horizonArc.rotation.x = Math.PI / 2.35;
    horizonArc.rotation.y = 0.42;
    spatialEnvGroup.add(horizonArc);

    // Floating iridescent prism crystal shards framing the outer universe
    const shardMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xc2dfff,
        metalness: 0.25,
        roughness: 0.06,
        clearcoat: 1.0,
        iridescence: 0.9,
        iridescenceIOR: 1.9,
        transparent: true,
        opacity: 0.34,
        envMapIntensity: 1.8,
      }),
    );
    const shardGeo = track(new THREE.OctahedronGeometry(0.32, 0));
    const shardEdgeGeo = track(new THREE.EdgesGeometry(shardGeo));
    const shardEdgeMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.36,
      }),
    );
    const prismShards: Array<{ group: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }> = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.5;
      const dist = 5.4 + (i % 2) * 1.45;
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(shardGeo, shardMat);
      mesh.scale.set(0.65, 1.85 + (i % 3) * 0.3, 0.65);
      const edges = new THREE.LineSegments(shardEdgeGeo, shardEdgeMat);
      edges.scale.copy(mesh.scale);
      grp.add(mesh);
      grp.add(edges);
      const basePos = new THREE.Vector3(
        Math.cos(ang) * dist,
        Math.sin(i * 1.9) * 1.7,
        Math.sin(ang) * dist - 2.8,
      );
      grp.position.copy(basePos);
      spatialEnvGroup.add(grp);
      prismShards.push({ group: grp, basePos, speed: 0.28 + (i % 3) * 0.12, phase: i * 1.2 });
    }

    // Far-field subtle architectural monolith pillars
    const monolithMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x11161c,
        metalness: 0.68,
        roughness: 0.34,
        clearcoat: 0.35,
        transparent: true,
        opacity: 0.34,
      }),
    );
    const monolithEdgeMat = track(
      new THREE.LineBasicMaterial({
        color: 0x9fb0c2,
        transparent: true,
        opacity: 0.13,
      }),
    );
    const monolithGeo = track(new THREE.BoxGeometry(0.18, 3.6, 0.18));
    const monolithEdgeGeo = track(new THREE.EdgesGeometry(monolithGeo));
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + 0.32;
      const dist = 7.6 + (i % 2) * 1.2;
      const pillar = new THREE.Group();
      pillar.add(new THREE.Mesh(monolithGeo, monolithMat));
      pillar.add(new THREE.LineSegments(monolithEdgeGeo, monolithEdgeMat));
      pillar.position.set(
        Math.cos(angle) * dist,
        (i % 2 === 0 ? -0.9 : 0.45) + Math.sin(i * 1.7) * 0.35,
        Math.sin(angle) * dist - 1.8,
      );
      pillar.scale.set(1, 0.72 + (i % 3) * 0.28, 1);
      pillar.rotation.y = -angle;
      spatialEnvGroup.add(pillar);
    }

    // 8 Floating Composite Sculptural Orbital Satellites + Curved Pathway Arcs
    const satelliteCount = 8;
    const satCrystalGeo = track(new THREE.OctahedronGeometry(0.11, 0));
    const satRingGeo = track(new THREE.TorusGeometry(0.19, 0.008, 8, 32));
    const satCoreGeo = track(new THREE.SphereGeometry(0.032, 8, 8));
    const satCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.76,
      }),
    );
    const satPathMat = track(
      new THREE.LineBasicMaterial({
        color: initialAccent,
        transparent: true,
        opacity: 0.16,
      }),
    );
    const satOrbitData: Array<{
      group: THREE.Group;
      ring: THREE.Mesh;
      pathLine: THREE.Line;
      pathGeo: THREE.BufferGeometry;
      baseAngle: number;
      radiusX: number;
      radiusZ: number;
      yOffset: number;
      speed: number;
    }> = [];

    const satPathSegs = 22;
    for (let i = 0; i < satelliteCount; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(satCrystalGeo, crystalMat);
      const ring = new THREE.Mesh(satRingGeo, brushedTitaniumMat);
      ring.rotation.x = Math.PI / 2.2;
      const coreDot = new THREE.Mesh(satCoreGeo, satCoreMat);
      group.add(body);
      group.add(ring);
      group.add(coreDot);
      spatialEnvGroup.add(group);

      const pathGeo = track(new THREE.BufferGeometry());
      pathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((satPathSegs + 1) * 3), 3));
      const pathLine = new THREE.Line(pathGeo, satPathMat);
      spatialEnvGroup.add(pathLine);

      satOrbitData.push({
        group,
        ring,
        pathLine,
        pathGeo,
        baseAngle: (i / satelliteCount) * Math.PI * 2,
        radiusX: 3.55 + (i % 3) * 0.42,
        radiusZ: 2.95 + ((i + 1) % 3) * 0.4,
        yOffset: Math.sin(i * 1.45) * 0.95,
        speed: (i % 2 === 0 ? 1 : -1) * (0.045 + (i % 3) * 0.012),
      });
    }

    // -------------------------------------------------------------------------
    // INTERACTIVE POINTER PARALLAX + DRAG ORBIT + RIPPLE + SCROLL REACTIVITY
    // -------------------------------------------------------------------------
    let pointerX = 0;
    let pointerY = 0;
    let dragActive = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let userYaw = 0;
    let userPitch = 0;
    let scrollZoomOffset = 0;
    let rippleAge = 10;
    let lastHoverRipple = 0;

    const triggerRipple = (nx: number, ny: number, strength = 1.0) => {
      const env = envRef.current;
      if (env.interactionMode === 'off') return;
      coreUniforms.uRippleOrigin.value.set(nx, -ny, 0.85).normalize();
      rippleAge = 0;
      coreUniforms.uRippleAmp.value = Math.min(
        0.24,
        0.095 * strength * Math.max(0.25, env.interactionIntensity),
      );
    };

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      const moveSpeed = Math.hypot(nx - pointerX, ny - pointerY);
      pointerX = nx;
      pointerY = ny;
      const env = envRef.current;
      if (env.interactionMode === 'ripple' && moveSpeed > 0.035 && performance.now() - lastHoverRipple > 240) {
        lastHoverRipple = performance.now();
        triggerRipple(nx, ny, 0.8);
      }
      if (dragActive && env.dragOrbitEnabled && env.interactionMode !== 'off') {
        userYaw += (e.clientX - dragStartX) * 0.0055 * Math.max(0.3, env.interactionIntensity);
        userPitch = Math.max(-0.85, Math.min(0.85, userPitch + (e.clientY - dragStartY) * 0.0045 * Math.max(0.3, env.interactionIntensity)));
        dragStartX = e.clientX;
        dragStartY = e.clientY;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'BUTTON' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.closest('button,a,input,textarea,select,form,[data-sphere-control]'))
      ) {
        return;
      }
      const env = envRef.current;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      if (env.interactionMode === 'ripple' || env.interactionMode === 'elastic') {
        triggerRipple(nx, ny, env.interactionMode === 'ripple' ? 1.25 : 0.72);
      }
      if (env.dragOrbitEnabled && env.interactionMode !== 'off') {
        dragActive = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
      }
    };
    const onPointerUp = () => {
      dragActive = false;
    };
    const onWheel = (e: WheelEvent) => {
      const env = envRef.current;
      if (!env.scrollReactive || env.interactionMode === 'off') return;
      scrollZoomOffset = Math.max(-1.1, Math.min(1.4, scrollZoomOffset + e.deltaY * 0.0012 * Math.max(0.25, env.interactionIntensity)));
      curTabShift += e.deltaY * 0.0005 * env.interactionIntensity;
    };

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', onResize);

    // Smooth interpolated state
    let curStream = 0.65;
    let curOrbit = 0.52;
    let curWave = 0.28;
    let curPrecision = 0.35;
    let curNodeSpread = 0.42;
    let curPathway = 0.48;
    let curMemory = 0.55;
    let curCrystal = 0.38;
    let curRotSpeed = 1.0;
    let curTabShift = 0;

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    const startTime = lastTime;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      const cfg = UNIVERSE_MODES[modeRef.current] ?? UNIVERSE_MODES.horizon;
      const env = envRef.current;
      const matSpec = materialRef.current;
      const boost = Math.min(1, Math.max(0, energyRef.current));
      const isLight = lightRef.current;
      const animT = (motionRef.current ? 0.6 : t) * Math.max(0.1, env.bgAnimIntensity);

      // Decay smooth tab-transition swirl impulse
      if (tabImpulseRef.current > 0.001) {
        tabImpulseRef.current = THREE.MathUtils.damp(tabImpulseRef.current, 0, 2.2, dt);
        curTabShift += dt * tabImpulseRef.current * 1.4;
      }

      // Live Nebula / Holo Prism / Aurora Field shader uniforms
      const targetThemeMix =
        env.cosmicTheme === 'holo-prism'
          ? 1
          : env.cosmicTheme === 'deep-void'
            ? 2
            : env.cosmicTheme === 'aurora-field'
              ? 3
              : 0;
      _primaryColor.set(env.primaryColor);
      _secondaryColor.set(env.secondaryColor);
      _targetColor.set(accentRef.current);

      nebulaUniforms.uTime.value = animT * env.fluidSpeed;
      nebulaUniforms.uPrimary.value.lerp(_primaryColor, 0.08);
      nebulaUniforms.uSecondary.value.lerp(_secondaryColor, 0.08);
      nebulaUniforms.uAccent.value.lerp(_targetColor, 0.08);
      nebulaUniforms.uNebulaDensity.value = THREE.MathUtils.damp(
        nebulaUniforms.uNebulaDensity.value,
        env.nebulaDensity,
        3.2,
        dt,
      );
      nebulaUniforms.uSpectrum.value = THREE.MathUtils.damp(
        nebulaUniforms.uSpectrum.value,
        env.spectrumIntensity,
        3.2,
        dt,
      );
      nebulaUniforms.uGlow.value = THREE.MathUtils.damp(
        nebulaUniforms.uGlow.value,
        env.atmosphericGlow,
        3.2,
        dt,
      );
      nebulaUniforms.uThemeMix.value = THREE.MathUtils.damp(
        nebulaUniforms.uThemeMix.value,
        targetThemeMix,
        2.6,
        dt,
      );
      nebulaUniforms.uLightMode.value = THREE.MathUtils.damp(
        nebulaUniforms.uLightMode.value,
        isLight ? 1 : 0,
        4,
        dt,
      );
      nebulaUniforms.uShift.value = curTabShift * 0.45 + userYaw * 0.2;

      // Adapt scene fog & lighting studio (Systems 06 & 09)
      const fogColor = isLight ? 0xf2f4f7 : 0x050608;
      (scene.fog as THREE.FogExp2).color.setHex(fogColor);
      const targetFog = Math.max(0.002, (0.012 + env.fogDensity * 0.056) * Math.max(0.55, 1.35 - env.cosmicDepth * 0.35));
      (scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp(
        (scene.fog as THREE.FogExp2).density,
        targetFog,
        3,
        dt,
      );
      const azRad = (env.lightAzimuth * Math.PI) / 180;
      keyLight.position.set(Math.sin(azRad) * 7.2, 5.8, Math.cos(azRad) * 6.4);
      keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, 2.1 * env.lightIntensity, 3, dt);
      hemi.intensity = THREE.MathUtils.damp(
        hemi.intensity,
        (isLight ? 1.25 : 0.85) * env.ambientIllumination,
        3,
        dt,
      );
      fillLight.intensity = THREE.MathUtils.damp(fillLight.intensity, 1.15 * env.ambientIllumination, 3, dt);

      // Rays (System 18)
      rayUniforms.uColor.value.lerp(_targetColor, 0.08);
      rayUniforms.uOpacity.value = env.lightRays * (isLight ? 0.04 : 0.14);
      rayUniforms.uTime.value = animT;
      rayGroup.rotation.z = Math.sin(animT * 0.18 + curTabShift * 0.25) * 0.06;

      // Stars & Dust (System 02 / 07 / 18)
      starMat.opacity = Math.min(0.95, env.starDistribution * env.particleQuantity * (isLight ? 0.25 : 0.92));
      starMat.size = 0.08 + env.particleSize * 0.1;
      dustMat.opacity = env.floatingDust * (isLight ? 0.18 : 0.48);
      dustMat.size = 0.03 + env.particleSize * 0.035;
      dustMat.color.setHex(isLight ? 0x64748b : 0xc8d4e2);

      // Living Background: Perspective Grid Universe
      customGridGroup.visible = env.gridVisible && env.gridOpacity > 0.01;
      if (customGridGroup.visible) {
        const gScale = 1.6 - Math.min(1.15, env.gridDensity * 0.55);
        gridFloor.scale.set(gScale, 1, gScale);
        gridCeiling.scale.set(gScale, 1, gScale);
        const scrollOffset = ((animT * 0.42) % gridStepSize) * gScale;
        gridFloor.position.z = -5.5 + scrollOffset;
        gridCeiling.position.z = -7.5 + scrollOffset * 0.6;
        gridFloorMat.color.lerp(_targetColor, 0.08);
        gridCeilingMat.color.lerp(_secondaryColor, 0.08);
        const lightScale = isLight ? 0.45 : 1.0;
        gridFloorMat.opacity = env.gridOpacity * 0.48 * lightScale;
        gridCeilingMat.opacity = env.gridOpacity * 0.18 * lightScale;
        customGridGroup.rotation.y = THREE.MathUtils.damp(
          customGridGroup.rotation.y,
          pointerX * 0.075 * env.parallaxStrength + curTabShift * 0.06,
          2.6,
          dt,
        );
        customGridGroup.rotation.x = THREE.MathUtils.damp(
          customGridGroup.rotation.x,
          pointerY * 0.04 * env.parallaxStrength,
          2.6,
          dt,
        );
      }

      // Living Background: Flowing Wave Ribbons
      bgWaveGroup.visible = env.waveIntensity > 0.02;
      if (bgWaveGroup.visible) {
        const waveTime = animT * env.waveSpeed;
        const wAmp = 0.18 + env.waveIntensity * 0.72;
        bgWaveGroup.rotation.y = THREE.MathUtils.damp(
          bgWaveGroup.rotation.y,
          pointerX * 0.08 * env.parallaxStrength,
          2.4,
          dt,
        );
        for (let w = 0; w < bgWaves.length; w++) {
          const bw = bgWaves[w];
          bw.mat.color.lerp(w % 2 === 0 ? _targetColor : _secondaryColor, 0.06);
          bw.mat.opacity = Math.min(0.46, env.waveIntensity * (isLight ? 0.12 : 0.24) * (1 - w * 0.1));
          const posAttr = bw.geo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i <= bgWaveSegs; i++) {
            const u = i / bgWaveSegs;
            const x = (u - 0.5) * 26;
            const waveY =
              bw.yBase +
              Math.sin(x * bw.freq + waveTime * 0.85 + bw.phase) * wAmp * bw.ampScale +
              Math.cos(x * bw.freq * 0.55 - waveTime * 0.52 + pointerX * 1.4) * wAmp * 0.35 +
              pointerY * 0.38 * env.parallaxStrength;
            const waveZ = bw.zBase + Math.sin(u * Math.PI * 2 + waveTime * 0.32 + bw.phase) * 0.6;
            posAttr.setXYZ(i, x, waveY, waveZ);
          }
          posAttr.needsUpdate = true;
        }
      }

      // Living Background: Spatial Particle Connecting Filaments
      particleLinksLines.visible = env.particleLinks && env.particleQuantity > 0.08;
      if (particleLinksLines.visible) {
        const linkDistSq = 12.2;
        for (let i = 0; i < linkNodeCount; i++) {
          const ns = linkNodeSeeds[i];
          const a = ns.phase + animT * ns.speed * Math.max(0.25, env.particleSpeed);
          linkNodeCoords[i * 3] = Math.cos(a) * ns.rx;
          linkNodeCoords[i * 3 + 1] = Math.sin(a * 0.9 + ns.tilt) * ns.ry;
          linkNodeCoords[i * 3 + 2] = Math.sin(a) * ns.rz - 2.6;
        }
        const lpAttr = linkGeo.getAttribute('position') as THREE.BufferAttribute;
        let segIdx = 0;
        for (let i = 0; i < linkNodeCount && segIdx < maxLinkSegments; i++) {
          const ax = linkNodeCoords[i * 3];
          const ay = linkNodeCoords[i * 3 + 1];
          const az = linkNodeCoords[i * 3 + 2];
          for (let j = i + 1; j < linkNodeCount && segIdx < maxLinkSegments; j++) {
            const dx = ax - linkNodeCoords[j * 3];
            const dy = ay - linkNodeCoords[j * 3 + 1];
            const dz = az - linkNodeCoords[j * 3 + 2];
            if (dx * dx + dy * dy + dz * dz < linkDistSq) {
              lpAttr.setXYZ(segIdx * 2, ax, ay, az);
              lpAttr.setXYZ(segIdx * 2 + 1, linkNodeCoords[j * 3], linkNodeCoords[j * 3 + 1], linkNodeCoords[j * 3 + 2]);
              segIdx++;
            }
          }
        }
        linkGeo.setDrawRange(0, segIdx * 2);
        lpAttr.needsUpdate = true;
        linkMat.color.lerp(_targetColor, 0.08);
        linkMat.opacity = Math.min(0.38, env.particleQuantity * (isLight ? 0.14 : 0.28));
        particleLinksLines.rotation.y = THREE.MathUtils.damp(
          particleLinksLines.rotation.y,
          pointerX * 0.12 * env.parallaxStrength + animT * 0.014,
          2.2,
          dt,
        );
      }

      // Preserved central sculpture material physics (Systems 01, 03, 04, 05, 20)
      const matLerp = motionRef.current ? 1 : 0.1;
      _matTargetColor.set(matSpec.heartColor);
      liquidMetalMat.color.lerp(_matTargetColor, matLerp);
      liquidMetalMat.metalness = THREE.MathUtils.lerp(liquidMetalMat.metalness, env.metalness, matLerp);
      liquidMetalMat.roughness = THREE.MathUtils.lerp(
        liquidMetalMat.roughness,
        Math.min(1, env.roughness + env.frostedIntensity * 0.35),
        matLerp,
      );
      liquidMetalMat.clearcoat = THREE.MathUtils.lerp(liquidMetalMat.clearcoat, env.reflectionSharpness, matLerp);
      liquidMetalMat.clearcoatRoughness = THREE.MathUtils.lerp(
        liquidMetalMat.clearcoatRoughness,
        Math.max(0.02, (1 - env.reflectionSharpness) * 0.45),
        matLerp,
      );
      liquidMetalMat.iridescence = THREE.MathUtils.lerp(liquidMetalMat.iridescence, env.iridescence, matLerp);
      liquidMetalMat.iridescenceIOR = THREE.MathUtils.lerp(
        liquidMetalMat.iridescenceIOR,
        1.3 + env.refractionIntensity * 0.85,
        matLerp,
      );
      liquidMetalMat.ior = THREE.MathUtils.lerp(liquidMetalMat.ior, 1.35 + env.refractionIntensity * 0.8, matLerp);
      liquidMetalMat.envMapIntensity = THREE.MathUtils.lerp(
        liquidMetalMat.envMapIntensity,
        env.envReflectionBoost * env.reflectionIntensity * 0.85,
        matLerp,
      );
      const targetHeartOpacity = isSoftwareGl
        ? Math.max(0.56, 1 - env.glassTransparency * 0.42)
        : Math.max(0.28, 1 - env.glassTransparency * 0.66);
      liquidMetalMat.opacity = THREE.MathUtils.lerp(liquidMetalMat.opacity, targetHeartOpacity, matLerp);
      if (!isSoftwareGl) {
        liquidMetalMat.transmission = THREE.MathUtils.lerp(
          liquidMetalMat.transmission,
          env.glassTransparency * (1 - env.metalness * 0.72),
          matLerp,
        );
      }
      const nextBump = getBumpTexture(matSpec.textureKind);
      if (liquidMetalMat.bumpMap !== nextBump) {
        liquidMetalMat.bumpMap = nextBump;
        liquidMetalMat.needsUpdate = true;
      }
      liquidMetalMat.bumpScale = matSpec.bumpScale;

      _matTargetColor.set(matSpec.ribbonColor);
      brushedTitaniumMat.color.lerp(_matTargetColor, matLerp);
      brushedTitaniumMat.metalness = THREE.MathUtils.lerp(brushedTitaniumMat.metalness, Math.max(0.25, env.metalness), matLerp);
      brushedTitaniumMat.roughness = THREE.MathUtils.lerp(brushedTitaniumMat.roughness, Math.max(0.04, env.roughness), matLerp);
      brushedTitaniumMat.envMapIntensity = env.envReflectionBoost * 1.1;

      _matTargetColor.set(matSpec.shellColor);
      crystalMat.color.lerp(_matTargetColor, matLerp);
      crystalMat.roughness = THREE.MathUtils.lerp(crystalMat.roughness, Math.max(0.03, env.frostedIntensity * 0.45), matLerp);
      crystalMat.iridescence = env.iridescence;
      crystalMat.opacity = THREE.MathUtils.lerp(
        crystalMat.opacity,
        isSoftwareGl ? Math.min(0.42, 0.14 + (1 - env.glassTransparency) * 0.3) : 0.18 + env.glassTransparency * 0.56,
        matLerp,
      );
      if (!isSoftwareGl) {
        crystalMat.transmission = THREE.MathUtils.lerp(crystalMat.transmission, env.glassTransparency * 0.85, matLerp);
      }

      // Prism shards respond to Systems 03 & 04
      shardMat.iridescence = 0.25 + env.iridescence * 0.75;
      shardMat.opacity = 0.16 + env.refractionIntensity * 0.32 + env.spectrumIntensity * 0.14;
      shardEdgeMat.color.lerp(_targetColor, 0.08);
      shardEdgeMat.opacity = 0.14 + env.spectrumIntensity * 0.42;

      // Update core GLSL uniforms (Systems 01, 03, 05, 10, 26)
      const SHAPE_ORDER = [
        'sphere',
        'blob',
        'multi-lobed',
        'sculptural',
        'facet',
        'cellular',
        'nebula',
        'toroid',
        'asymmetric',
        'procedural',
      ];
      const targetShapeIdx = Math.max(0, SHAPE_ORDER.indexOf(env.liquidShape));
      coreUniforms.uShapeId.value = THREE.MathUtils.damp(coreUniforms.uShapeId.value, targetShapeIdx, 3.2, dt);
      coreUniforms.uSmooth.value = THREE.MathUtils.damp(coreUniforms.uSmooth.value, env.liquidSmoothness, 3.0, dt);
      coreUniforms.uLobeCount.value = THREE.MathUtils.damp(coreUniforms.uLobeCount.value, env.lobeCount, 3.0, dt);
      coreUniforms.uLobeIntensity.value = THREE.MathUtils.damp(coreUniforms.uLobeIntensity.value, env.lobeIntensity, 3.0, dt);
      coreUniforms.uIrregularity.value = THREE.MathUtils.damp(coreUniforms.uIrregularity.value, env.surfaceIrregularity, 3.0, dt);
      coreUniforms.uSymmetry.value = THREE.MathUtils.damp(coreUniforms.uSymmetry.value, env.symmetry, 3.0, dt);
      coreUniforms.uMorphIntensity.value = THREE.MathUtils.damp(coreUniforms.uMorphIntensity.value, env.morphIntensity, 3.0, dt);
      rippleAge += dt;
      coreUniforms.uRippleAge.value = rippleAge;
      coreUniforms.uSpectrum.value = THREE.MathUtils.damp(coreUniforms.uSpectrum.value, env.spectrumIntensity, 3.0, dt);
      coreUniforms.uSecondary.value.lerp(_secondaryColor, 0.08);
      coreUniforms.uEmissiveBoost.value = THREE.MathUtils.lerp(
        coreUniforms.uEmissiveBoost.value,
        (matSpec.heartEmissiveBoost + env.atmosphericGlow * 0.22 + boost * 0.25) * env.emissionStrength,
        matLerp,
      );

      // Accent propagation across every glowing element
      coreUniforms.uAccent.value.lerp(_targetColor, 0.08);
      rimLight.color.lerp(_targetColor, 0.08);
      internalPulseLight.color.lerp(_targetColor, 0.08);
      innerSeedMat.color.lerp(_targetColor, 0.08);
      streamMat.color.lerp(_targetColor, 0.08);
      streamMat.emissive.lerp(_targetColor, 0.08);
      beaconMat.color.lerp(_targetColor, 0.08);
      tickMat.color.lerp(_targetColor, 0.08);
      tickMat.emissive.lerp(_targetColor, 0.08);
      waveMat.color.lerp(_targetColor, 0.08);
      (cageA.material as THREE.LineBasicMaterial).color.lerp(_targetColor, 0.08);
      nodeMeshMat.emissive.lerp(_targetColor, 0.08);
      filamentMat.color.lerp(_targetColor, 0.08);
      haloArcMat.color.lerp(_targetColor, 0.08);
      horizonArcMat.color.lerp(_targetColor, 0.08);
      satCoreMat.color.lerp(_targetColor, 0.08);
      satPathMat.color.lerp(_targetColor, 0.08);

      // Exponential damping toward target capability mode
      const dampLambda = 2.8;
      curStream = THREE.MathUtils.damp(curStream, cfg.streamIntensity + boost * 0.2, dampLambda, dt);
      curOrbit = THREE.MathUtils.damp(curOrbit, cfg.orbitSweep, dampLambda, dt);
      curWave = THREE.MathUtils.damp(curWave, cfg.waveAmplitude + boost * 0.15, dampLambda, dt);
      curPrecision = THREE.MathUtils.damp(curPrecision, cfg.precisionLock, dampLambda, dt);
      curNodeSpread = THREE.MathUtils.damp(curNodeSpread, cfg.nodeSpread, dampLambda, dt);
      curPathway = THREE.MathUtils.damp(curPathway, cfg.pathwayActivity + boost * 0.3, dampLambda, dt);
      curMemory = THREE.MathUtils.damp(curMemory, cfg.memoryRings, dampLambda, dt);
      curCrystal = THREE.MathUtils.damp(curCrystal, cfg.crystalOpen, dampLambda, dt);
      curRotSpeed = THREE.MathUtils.damp(curRotSpeed, cfg.rotationSpeed * env.orbitalSpeed, 2.4, dt);

      // Camera Studio (System 19) + smooth tab-change choreography + scroll reactivity
      scrollZoomOffset = THREE.MathUtils.damp(scrollZoomOffset, 0, 1.4, dt);
      if (Math.abs(camera.fov - env.cameraFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, env.cameraFov, 4, dt);
        camera.updateProjectionMatrix();
      }
      const interactSign =
        env.interactionMode === 'repel' ? -1 : env.interactionMode === 'off' ? 0 : 1;
      const interactAmp =
        env.interactionMode === 'off'
          ? 0
          : env.interactionMode === 'elastic'
            ? env.interactionIntensity * 1.45
            : env.interactionIntensity;
      const moveMult = env.cameraMovement * env.perspectiveIntensity * env.parallaxStrength;
      const tabShiftX = Math.sin(curTabShift * 0.6) * 0.42 * moveMult * tabImpulseRef.current;
      const tabShiftZ = tabImpulseRef.current * 0.45 * moveMult;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        cfg.camera[0] + pointerX * 0.38 * moveMult * interactSign + tabShiftX,
        2.2,
        dt,
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        cfg.camera[1] + env.cameraElevation * 0.45 - pointerY * 0.24 * moveMult * interactSign,
        2.2,
        dt,
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        Math.max(4.4, cfg.camera[2] * (0.86 + env.backgroundDepth * 0.14) + tabShiftZ + scrollZoomOffset),
        2.2,
        dt,
      );
      camera.lookAt(sculptureRoot.position.x * 0.35, sculptureRoot.position.y * 0.35, 0);

      // Size & Position Laboratory (System 25) + interactive lean
      const leanX = env.interactionMode === 'off' ? 0 : pointerX * 0.28 * interactAmp * interactSign;
      const leanY = env.interactionMode === 'off' ? 0 : -pointerY * 0.2 * interactAmp * interactSign;
      sculptureRoot.position.x = THREE.MathUtils.damp(sculptureRoot.position.x, cfg.coreOffset[0] + env.blobOffsetX + leanX, 2.6, dt);
      sculptureRoot.position.y = THREE.MathUtils.damp(sculptureRoot.position.y, cfg.coreOffset[1] + env.blobOffsetY + leanY, 2.6, dt);
      sculptureRoot.position.z = THREE.MathUtils.damp(sculptureRoot.position.z, cfg.coreOffset[2], 2.4, dt);
      const baseScale = cfg.coreScale * getAspectFit(camera.aspect) * env.blobScale;
      const elasticPulse =
        env.interactionMode === 'elastic'
          ? 1 + Math.sin(animT * 2.4) * 0.03 * interactAmp + Math.hypot(pointerX, pointerY) * 0.04 * interactAmp
          : 1;
      sculptureRoot.scale.x = THREE.MathUtils.damp(sculptureRoot.scale.x, baseScale * env.blobWidth * elasticPulse, 2.6, dt);
      sculptureRoot.scale.y = THREE.MathUtils.damp(sculptureRoot.scale.y, baseScale * env.blobHeight * elasticPulse, 2.6, dt);
      sculptureRoot.scale.z = THREE.MathUtils.damp(sculptureRoot.scale.z, baseScale * env.blobDepth * elasticPulse, 2.6, dt);

      // Liquid core motion (System 01)
      const blobSpin = curRotSpeed * Math.max(0, env.blobRotationSpeed);
      coreUniforms.uTime.value = animT * env.fluidSpeed * (0.85 + blobSpin * 0.2);
      coreUniforms.uWaveAmp.value =
        (0.032 + curWave * 0.055 + boost * 0.032) * env.liquidDeformation * matSpec.waveAmpScale;
      internalPulseLight.intensity =
        (2.8 + Math.sin(animT * 1.4) * 1.0 + curStream * 1.2 + boost * 2.0) *
        (0.65 + env.atmosphericGlow * 0.75) *
        Math.max(0.2, env.emissionStrength);

      travellingKeyLight.position.set(
        Math.cos(animT * 0.55) * 3.8,
        Math.sin(animT * 0.4) * 2.2,
        Math.sin(animT * 0.55) * 3.8,
      );

      // Dynamic ring visibility & geometry topology (System 08)
      const geoSpread =
        env.orbitalGeometry === 'hyperbolic'
          ? 1.18
          : env.orbitalGeometry === 'crystalline'
            ? 0.92
            : env.orbitalGeometry === 'minimal'
              ? 0.85
              : 1.0;
      controllableRings.forEach((ring, i) => {
        ring.visible = i < env.ringCount;
      });
      memoryGroup.scale.setScalar((0.9 + curMemory * 0.16) * geoSpread);

      if (!motionRef.current) {
        const ptrTiltX = pointerX * 0.3 * interactAmp * interactSign;
        const ptrTiltY = pointerY * 0.18 * interactAmp * interactSign;
        const orbitDamp = env.interactionMode === 'elastic' ? 1.85 : 3.0;
        orbitRig.rotation.y = THREE.MathUtils.damp(
          orbitRig.rotation.y,
          userYaw + ptrTiltX + animT * 0.085 * blobSpin + curTabShift * 0.18,
          orbitDamp,
          dt,
        );
        orbitRig.rotation.x = THREE.MathUtils.damp(
          orbitRig.rotation.x,
          userPitch + ptrTiltY + Math.sin(animT * 0.25) * 0.09,
          orbitDamp,
          dt,
        );

        heartMesh.rotation.y = animT * 0.18 * blobSpin;
        innerSeed.rotation.y = -animT * 0.45 * blobSpin;
        innerSeed.rotation.x = animT * 0.3 * Math.max(0.2, env.blobRotationSpeed);

        crystalGroup.rotation.y = -animT * 0.14 * blobSpin;
        crystalGroup.rotation.z = animT * 0.08 * Math.max(0.2, env.blobRotationSpeed);

        primaryRibbon.rotation.z = animT * 0.12 * blobSpin;
        primaryRibbon.rotation.x = Math.sin(animT * 0.22) * 0.18;

        streamRibbon.rotation.y = -animT * 0.22 * blobSpin;
        streamThin.rotation.z = animT * 0.28 * blobSpin;

        ringA.rotation.z = animT * 0.1 * (0.6 + curMemory) * env.orbitalSpeed;
        ringB.rotation.z = -animT * 0.08 * (0.6 + curMemory) * env.orbitalSpeed;
        ringC.rotation.z = animT * 0.055 * (0.6 + curMemory) * env.orbitalSpeed;
        extraRings.forEach((er, idx) => {
          er.rotation.z = (idx % 2 === 0 ? 1 : -1) * animT * (0.045 + idx * 0.015) * env.orbitalSpeed;
        });

        arc1.rotation.z = animT * 0.26 * (0.5 + curOrbit);
        arc2.rotation.z = Math.PI + animT * 0.26 * (0.5 + curOrbit);

        cageA.rotation.y = animT * 0.15 * blobSpin;
        cageB.rotation.x = -animT * 0.08 * blobSpin;

        haloArc.rotation.z = -animT * 0.045 * blobSpin;
        dustPoints.rotation.y = animT * 0.025 * env.particleSpeed;
        starPoints.rotation.y = animT * 0.011 * env.particleSpeed + curTabShift * 0.04;
      }

      // Scale & opacity transforms per capability signature
      const crystalScale = 0.94 + curCrystal * 0.26;
      crystalGroup.scale.setScalar(crystalScale);
      crystalEdgeMat.opacity = Math.min(0.84, matSpec.shellEdgeOpacity * (0.75 + curCrystal * 0.6));
      haloArcMat.opacity = 0.14 + curOrbit * 0.22;

      streamMat.opacity = 0.24 + curStream * 0.72;
      streamMat.emissiveIntensity = 0.3 + curStream * 0.88;
      streamGroup.scale.setScalar(0.95 + curStream * 0.14);

      ringCMat.opacity = 0.18 + curMemory * 0.42;
      videoGroup.scale.setScalar(0.82 + curOrbit * 0.34);
      arcMat.opacity = 0.2 + curOrbit * 0.76;

      precisionGroup.scale.setScalar(0.85 + curPrecision * 0.3);
      (cageA.material as THREE.LineBasicMaterial).opacity = 0.08 + curPrecision * 0.56;
      (cageB.material as THREE.LineBasicMaterial).opacity = 0.03 + curPrecision * 0.28;

      const beaconSpeed = 0.45 + curPathway * 1.1;
      for (let i = 0; i < beaconCount; i++) {
        const usePrimary = i % 2 === 0;
        const tParam = (i / beaconCount) * Math.PI * 2 + animT * beaconSpeed * (usePrimary ? 0.55 : -0.45);
        if (usePrimary) {
          evalTorusKnotPoint(tParam, 1.68, 2, 3, 1.0, _tmpVecA);
        } else {
          evalTorusKnotPoint(tParam, 1.88, 3, 2, 0.95 + curStream * 0.14, _tmpVecA);
        }
        _dummy.position.copy(_tmpVecA);
        _dummy.scale.setScalar(0.65 + curPathway * 0.9);
        _dummy.updateMatrix();
        beacons.setMatrixAt(i, _dummy.matrix);
      }
      beacons.instanceMatrix.needsUpdate = true;

      // Audio standing waves
      waveMat.opacity = 0.08 + curWave * 0.78;
      for (let w = 0; w < waveLines.length; w++) {
        const wl = waveLines[w];
        const posAttr = wl.geo.getAttribute('position') as THREE.BufferAttribute;
        const amp = 0.015 + curWave * 0.24;
        for (let i = 0; i < waveSegments; i++) {
          const a = (i / waveSegments) * Math.PI * 2;
          const ripple = Math.sin(a * wl.freq + animT * 2.2 + wl.phase) * amp;
          const radial = wl.baseRadius + Math.cos(a * (wl.freq - 2) - animT * 1.5) * (amp * 0.45);
          posAttr.setXYZ(i, Math.cos(a) * radial, ripple, Math.sin(a) * radial);
        }
        posAttr.needsUpdate = true;
      }

      // Research nodes & filaments
      const filAttr = filamentGeo.getAttribute('position') as THREE.BufferAttribute;
      filamentMat.opacity = 0.06 + curNodeSpread * 0.34;
      for (let i = 0; i < nodeCount; i++) {
        const dir = nodeBaseDirs[i];
        const radius = (0.72 + curNodeSpread * 0.56) * nodeBaseRadii[i];
        const drift = Math.sin(animT * 0.7 + i * 0.9) * 0.08;
        const px = dir.x * (radius + drift);
        const py = dir.y * (radius + drift * 0.5);
        const pz = dir.z * (radius + drift);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(animT * 0.4 + i, animT * 0.3, 0);
        _dummy.scale.setScalar(0.55 + curNodeSpread * 0.85);
        _dummy.updateMatrix();
        nodesInstanced.setMatrixAt(i, _dummy.matrix);
        filAttr.setXYZ(i * 2, dir.x * 1.05, dir.y * 1.05, dir.z * 1.05);
        filAttr.setXYZ(i * 2 + 1, px, py, pz);
      }
      nodesInstanced.instanceMatrix.needsUpdate = true;
      filAttr.needsUpdate = true;

      // Surrounding spatial environment + floating prism shards
      spatialEnvGroup.position.x = THREE.MathUtils.damp(
        spatialEnvGroup.position.x,
        sculptureRoot.position.x * 0.42,
        2.2,
        dt,
      );
      spatialEnvGroup.position.y = THREE.MathUtils.damp(
        spatialEnvGroup.position.y,
        sculptureRoot.position.y * 0.42,
        2.2,
        dt,
      );
      spatialEnvGroup.rotation.y = THREE.MathUtils.damp(
        spatialEnvGroup.rotation.y,
        userYaw * 0.38 + pointerX * 0.16 + curTabShift * 0.12,
        2.4,
        dt,
      );
      horizonRingA.rotation.z = animT * 0.018 * env.orbitalSpeed;
      horizonRingB.rotation.z = -animT * 0.012 * env.orbitalSpeed;
      horizonArc.rotation.z = animT * 0.036 * env.orbitalSpeed;
      horizonArcMat.opacity = 0.08 + curOrbit * 0.14 + boost * 0.1;
      satPathMat.opacity = 0.06 + curPathway * 0.14 + boost * 0.12;
      satCoreMat.opacity = 0.45 + curPathway * 0.4;

      for (let i = 0; i < prismShards.length; i++) {
        const s = prismShards[i];
        s.group.position.y = s.basePos.y + Math.sin(animT * s.speed + s.phase) * 0.42;
        s.group.rotation.y = animT * 0.25 * s.speed + s.phase;
        s.group.rotation.x = Math.sin(animT * 0.3 + s.phase) * 0.22;
      }

      const corePosX = sculptureRoot.position.x * 0.6;
      const corePosY = sculptureRoot.position.y * 0.6;
      const corePosZ = sculptureRoot.position.z * 0.6;
      for (let i = 0; i < satOrbitData.length; i++) {
        const sat = satOrbitData[i];
        const a = sat.baseAngle + animT * sat.speed * (0.7 + curRotSpeed * 0.4);
        const sx = Math.cos(a) * sat.radiusX;
        const sz = Math.sin(a) * sat.radiusZ - 0.6;
        const sy = sat.yOffset + Math.sin(animT * 0.52 + i * 1.1) * 0.18;
        sat.group.position.set(sx, sy, sz);
        sat.group.rotation.y = animT * 0.35 + i;
        sat.ring.rotation.z = -animT * 0.48;

        const pAttr = sat.pathGeo.getAttribute('position') as THREE.BufferAttribute;
        const mx = (sx + corePosX) * 0.5;
        const my = (sy + corePosY) * 0.5 + (i % 2 === 0 ? 0.55 : -0.45);
        const mz = (sz + corePosZ) * 0.5 - 0.3;
        for (let s = 0; s <= satPathSegs; s++) {
          const u = s / satPathSegs;
          const inv = 1 - u;
          pAttr.setXYZ(
            s,
            inv * inv * sx + 2 * inv * u * mx + u * u * corePosX,
            inv * inv * sy + 2 * inv * u * my + u * u * corePosY,
            inv * inv * sz + 2 * inv * u * mz + u * u * corePosZ,
          );
        }
        pAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (motionRef.current) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    triggerRedrawRef.current = () => {
      if (!disposed) tick();
    };
    tick();

    return () => {
      triggerRedrawRef.current = null;
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      for (const d of disposables) d.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      className={`pointer-events-auto relative h-full w-full overflow-hidden ${className}`}
      data-testid="ark-universe-3d"
      aria-label="Interactive living 3D ARK.VOID intelligence core"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLightTheme
            ? 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.12) 0%, rgba(242,244,247,0.92) 48%, rgba(226,232,240,0.96) 100%)'
            : 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.14) 0%, rgba(8,11,14,0.86) 44%, rgba(3,4,6,0.98) 100%)',
        }}
      />
      {!contextLost && <div ref={mountRef} className="relative z-10 h-full w-full" />}
    </div>
  );
}
