import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface ArkCore3DProps {
  accentHex?: string;
  reducedMotion?: boolean;
}

/**
 * Composite procedural 3D architectural core representing ARK.VOID.
 * Uses RoomEnvironment reflections, software-WebGL pacing, and full cleanup.
 */
export function ArkCore3D({ accentHex = '#10b981', reducedMotion = false }: ArkCore3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const accentRef = useRef(accentHex);
  const motionRef = useRef(reducedMotion);
  accentRef.current = accentHex;
  motionRef.current = reducedMotion;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Probe for software WebGL renderer (SwiftShader / llvmpipe / WARP)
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

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 400, container.clientHeight || 400);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 400) / Math.max(1, container.clientHeight || 400),
      0.1,
      50,
    );
    camera.position.set(0, 0.25, 7.9);

    // 3-point lighting rig with warm/cool separation
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0b0f12, 0.8);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
    key.position.set(4, 5, 5);
    scene.add(key);

    const accentColor = new THREE.Color(accentRef.current);
    const rim = new THREE.DirectionalLight(accentColor, 2.6);
    rim.position.set(-4.5, -1.5, -3);
    scene.add(rim);

    // Composite multi-part assembly (6 distinct structural elements)
    const assembly = new THREE.Group();
    scene.add(assembly);

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x111518,
      metalness: 0.72,
      roughness: 0.32,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
    });

    const titaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0x5d6770,
      metalness: 0.92,
      roughness: 0.22,
    });

    const coreCrystalMat = new THREE.MeshPhysicalMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.48,
      metalness: 0.15,
      roughness: 0.12,
      clearcoat: 1.0,
      transmission: isSoftwareGl ? 0 : 0.45,
      transparent: true,
      opacity: isSoftwareGl ? 0.78 : 0.92,
    });

    const innerCoreGeo = new THREE.OctahedronGeometry(0.72, 0);
    const innerCore = new THREE.Mesh(innerCoreGeo, coreCrystalMat);
    assembly.add(innerCore);

    const outerCageGeo = new THREE.IcosahedronGeometry(1.18, 0);
    const outerWireGeo = new THREE.EdgesGeometry(outerCageGeo);
    const outerWireMat = new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.55,
    });
    const outerWire = new THREE.LineSegments(outerWireGeo, outerWireMat);
    assembly.add(outerWire);

    // Twin ultra-slim obsidian brackets framing the crystal without obscuring the backdrop
    const finGeo = new THREE.BoxGeometry(0.055, 1.48, 0.14);
    const leftFin = new THREE.Mesh(finGeo, obsidianMat);
    leftFin.position.set(-1.32, 0, 0);
    leftFin.rotation.z = 0.1;
    assembly.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, obsidianMat);
    rightFin.position.set(1.32, 0, 0);
    rightFin.rotation.z = -0.1;
    assembly.add(rightFin);

    // Outer gimbal rings
    const ringGeoA = new THREE.TorusGeometry(1.85, 0.032, 16, 72);
    const ringA = new THREE.Mesh(ringGeoA, titaniumMat);
    ringA.rotation.x = Math.PI / 2.35;
    assembly.add(ringA);

    const ringGeoB = new THREE.TorusGeometry(2.22, 0.02, 12, 72);
    const ringB = new THREE.Mesh(ringGeoB, obsidianMat);
    ringB.rotation.y = Math.PI / 4;
    ringB.rotation.x = Math.PI / 6;
    assembly.add(ringB);

    // Orbiting telemetry node markers using InstancedMesh
    const markerGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const markerMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.8,
    });
    const markerCount = 24;
    const markers = new THREE.InstancedMesh(markerGeo, markerMat, markerCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < markerCount; i++) {
      const angle = (i / markerCount) * Math.PI * 2;
      const r = 1.85;
      dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
      dummy.rotation.set(0, 0, angle);
      dummy.scale.setScalar(i % 6 === 0 ? 1.5 : 0.75);
      dummy.updateMatrix();
      markers.setMatrixAt(i, dummy.matrix);
    }
    markers.instanceMatrix.needsUpdate = true;
    markers.computeBoundingSphere();
    ringA.add(markers);

    let frameId = 0;
    let disposed = false;
    let pointerX = 0;
    let pointerY = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize);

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

    const liveAccent = new THREE.Color();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      liveAccent.set(accentRef.current);
      coreCrystalMat.color.lerp(liveAccent, 0.1);
      coreCrystalMat.emissive.lerp(liveAccent, 0.1);
      outerWireMat.color.lerp(liveAccent, 0.1);
      markerMat.color.lerp(liveAccent, 0.1);
      markerMat.emissive.lerp(liveAccent, 0.1);
      rim.color.lerp(liveAccent, 0.1);

      if (!motionRef.current) {
        innerCore.rotation.y += dt * 0.42;
        innerCore.rotation.x = Math.sin(elapsed * 0.4) * 0.28;
        outerWire.rotation.y -= dt * 0.22;
        ringA.rotation.z += dt * 0.14;
        ringB.rotation.z -= dt * 0.1;
        assembly.rotation.y = THREE.MathUtils.damp(assembly.rotation.y, pointerX * 0.35, 3, dt);
        assembly.rotation.x = THREE.MathUtils.damp(assembly.rotation.x, pointerY * 0.22, 3, dt);
      }

      renderer.render(scene, camera);

      if (motionRef.current) {
        return;
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      innerCoreGeo.dispose();
      outerCageGeo.dispose();
      outerWireGeo.dispose();
      finGeo.dispose();
      ringGeoA.dispose();
      ringGeoB.dispose();
      markerGeo.dispose();
      obsidianMat.dispose();
      titaniumMat.dispose();
      coreCrystalMat.dispose();
      outerWireMat.dispose();
      markerMat.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="ark-core-3d"
      aria-label="Interactive geometric ARK.VOID core sculpture"
      className="h-full w-full"
    />
  );
}
