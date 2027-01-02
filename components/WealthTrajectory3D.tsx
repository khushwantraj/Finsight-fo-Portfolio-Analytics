import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PersonalFinanceData, Page, SupportedCurrency } from '../types';
import { formatAxisCurrency, formatCurrency } from '../utils/calculations';

interface WealthTrajectory3DProps {
  data: PersonalFinanceData;
  setActivePage?: (page: Page) => void;
  compact?: boolean;
  currency?: SupportedCurrency;
  fxUsdToInr?: number | null;
}

type CameraPreset = 'overview' | 'ridge' | 'peak' | 'topdown';
type MaterialFinish = 'obsidian' | 'titanium' | 'emerald';

// Pre-allocated module-scope scratch objects to guarantee zero GC in render loop
const _scratchVec3 = new THREE.Vector3();
const _scratchTarget = new THREE.Vector3();
const _scratchMatrix = new THREE.Matrix4();
const _scratchColor = new THREE.Color();
const _dummyObj = new THREE.Object3D();

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [18, 13, 20], target: [0, 2.5, 0] },
  ridge: { pos: [-14, 8, 16], target: [2, 3.2, -2] },
  peak: { pos: [10, 9, -15], target: [4, 4.5, -4] },
  topdown: { pos: [0, 26, 4], target: [0, 0, 0] },
};

function createProceduralGridTexture(maxAnisotropy: number, finish: MaterialFinish): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgMap: Record<MaterialFinish, string> = {
      obsidian: '#0f172a',
      titanium: '#1e293b',
      emerald: '#062c22',
    };
    const lineMap: Record<MaterialFinish, string> = {
      obsidian: 'rgba(56, 189, 248, 0.28)',
      titanium: 'rgba(226, 232, 240, 0.32)',
      emerald: 'rgba(16, 185, 129, 0.32)',
    };
    ctx.fillStyle = bgMap[finish];
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = lineMap[finish];
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a composite 7-part procedural 3D Milestone Beacon (THREE.Group)
 * pivoted at bottom-center (y = 0) so it sits flush on the terrain surface.
 */
function buildMilestoneBeaconGroup(
  accentHex: number,
  shadowTex: THREE.CanvasTexture,
  scaleHeight: number
): THREE.Group {
  const group = new THREE.Group();

  // 1. Contact shadow plane (flush at y = 0.02)
  const shadowGeo = new THREE.PlaneGeometry(2.2, 2.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.48,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.02;
  group.add(shadowMesh);

  // 2. Primary silhouette: Lathed stepped pedestal base
  const lathePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.65, 0.0),
    new THREE.Vector2(0.58, 0.18),
    new THREE.Vector2(0.42, 0.25),
    new THREE.Vector2(0.38, 0.45),
    new THREE.Vector2(0.0, 0.45),
  ];
  const baseGeo = new THREE.LatheGeometry(lathePoints, 24);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.22,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 3. Secondary read: Beveled extruded wealth column
  const octShape = new THREE.Shape();
  const radius = 0.24;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) octShape.moveTo(x, y);
    else octShape.lineTo(x, y);
  }
  octShape.closePath();

  const pillarHeight = Math.max(0.8, scaleHeight);
  const extrudeGeo = new THREE.ExtrudeGeometry(octShape, {
    steps: 1,
    depth: pillarHeight,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  extrudeGeo.rotateX(-Math.PI / 2);
  const pillarMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    metalness: 0.6,
    roughness: 0.5,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });
  const pillarMesh = new THREE.Mesh(extrudeGeo, pillarMat);
  pillarMesh.position.y = 0.45;
  pillarMesh.castShadow = true;
  pillarMesh.receiveShadow = true;
  pillarMesh.name = 'pillar';
  group.add(pillarMesh);

  // 4. Brushed metallic collar ring
  const collarGeo = new THREE.TorusGeometry(0.34, 0.045, 16, 32);
  collarGeo.rotateX(Math.PI / 2);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.92,
    roughness: 0.18,
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.position.y = 0.45 + pillarHeight * 0.5;
  collarMesh.name = 'collar';
  group.add(collarMesh);

  // 5. Upper capital platform
  const capGeo = new THREE.CylinderGeometry(0.38, 0.26, 0.18, 24);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.8,
    roughness: 0.45,
  });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.y = 0.45 + pillarHeight + 0.09;
  capMesh.name = 'cap';
  group.add(capMesh);

  // 6. Accent detail: Luminous diamond crown
  const crownGeo = new THREE.OctahedronGeometry(0.26, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.55,
    metalness: 0.3,
    roughness: 0.15,
  });
  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.position.y = 0.45 + pillarHeight + 0.48;
  crownMesh.castShadow = true;
  crownMesh.name = 'crown';
  group.add(crownMesh);

  // 7. Orbital gyroscope ring around crown
  const orbitGeo = new THREE.TorusGeometry(0.44, 0.022, 12, 36);
  const orbitMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    metalness: 0.9,
    roughness: 0.2,
  });
  const orbitMesh = new THREE.Mesh(orbitGeo, orbitMat);
  orbitMesh.position.y = 0.45 + pillarHeight + 0.48;
  orbitMesh.rotation.x = Math.PI / 3;
  orbitMesh.rotation.y = Math.PI / 6;
  orbitMesh.name = 'orbitRing';
  group.add(orbitMesh);

  return group;
}

const WealthTrajectory3D: React.FC<WealthTrajectory3DProps> = ({
  data,
  setActivePage,
  compact = false,
  currency = 'INR',
  fxUsdToInr = null,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Seed initial controls from live personalFinanceData state
  const initialSavingsRate = useMemo(() => {
    if (data.savingsRate && data.savingsRate > 0) {
      return Math.min(Math.max(Math.round(data.savingsRate / 5) * 5, 5), 60);
    }
    return 25;
  }, [data.savingsRate]);

  const initialReturnCagr = useMemo(() => {
    if (data.investmentCAGR && data.investmentCAGR > 0) {
      return Math.min(Math.max(Math.round(data.investmentCAGR), 6), 20);
    }
    return 12;
  }, [data.investmentCAGR]);

  // Interactive Controls State
  const [horizonYears, setHorizonYears] = useState<number>(20);
  const [savingsBoostPct, setSavingsBoostPct] = useState<number>(initialSavingsRate);
  const [expectedReturnPct, setExpectedReturnPct] = useState<number>(initialReturnCagr);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [finish, setFinish] = useState<MaterialFinish>('obsidian');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [useHypotheticalBaseline, setUseHypotheticalBaseline] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [webglFallbackReason, setWebglFallbackReason] = useState<string | null>(null);
  const [selectedMilestone, setSelectedMilestone] = useState<{
    year: number;
    nominalWealth: number;
    realWealth: number;
    erosionLoss: number;
  } | null>(null);

  const actualNetWorth = Math.max(data.netWorth || data.totalInvestmentValue || 0, 0);
  const actualIncome = Math.max(data.postTaxIncome || data.income || 0, 0);
  const hasRealBase = actualNetWorth > 0 || actualIncome > 0;

  // Never silently fabricate non-zero values; only use hypothetical defaults when user explicitly enables preview
  const baseNetWorth =
    actualNetWorth > 0 ? actualNetWorth : useHypotheticalBaseline ? 250000 : 0;
  const monthlyIncome =
    actualIncome > 0 ? actualIncome : useHypotheticalBaseline ? 85000 : 0;
  const personalInflation =
    data.personalInflation > 0
      ? data.personalInflation
      : data.nationalAverageInflation ?? (useHypotheticalBaseline ? 6.0 : 0);
  const monthlyContribution = monthlyIncome * (savingsBoostPct / 100);

  const milestones = useMemo(() => {
    const years = [
      Math.max(1, Math.round(horizonYears * 0.25)),
      Math.max(2, Math.round(horizonYears * 0.5)),
      Math.max(3, Math.round(horizonYears * 0.75)),
      horizonYears,
    ];
    const rNominal = expectedReturnPct / 100;
    const rInflation = personalInflation / 100;
    const rReal = (1 + rNominal) / (1 + rInflation) - 1;

    return years.map((yr) => {
      const annualContrib = monthlyContribution * 12;
      const nominalWealth =
        baseNetWorth * Math.pow(1 + rNominal, yr) +
        annualContrib * ((Math.pow(1 + rNominal, yr) - 1) / Math.max(rNominal, 0.001));
      const realWealth =
        baseNetWorth * Math.pow(1 + rReal, yr) +
        annualContrib * ((Math.pow(1 + rReal, yr) - 1) / Math.max(rReal, 0.001));
      const erosionLoss = Math.max(0, nominalWealth - realWealth);
      return {
        year: yr,
        nominalWealth,
        realWealth,
        erosionLoss,
      };
    });
  }, [horizonYears, savingsBoostPct, expectedReturnPct, baseNetWorth, monthlyContribution, personalInflation]);

  const projectionSeries2D = useMemo(() => {
    const rNominal = expectedReturnPct / 100;
    const rInflation = personalInflation / 100;
    const rReal = (1 + rNominal) / (1 + rInflation) - 1;
    const annualContrib = monthlyContribution * 12;

    const rows: Array<{ yearLabel: string; nominal: number; real: number; erosion: number }> = [];
    for (let yr = 0; yr <= horizonYears; yr++) {
      const nominal =
        yr === 0
          ? baseNetWorth
          : baseNetWorth * Math.pow(1 + rNominal, yr) +
            annualContrib * ((Math.pow(1 + rNominal, yr) - 1) / Math.max(rNominal, 0.001));
      const real =
        yr === 0
          ? baseNetWorth
          : baseNetWorth * Math.pow(1 + rReal, yr) +
            annualContrib * ((Math.pow(1 + rReal, yr) - 1) / Math.max(rReal, 0.001));
      rows.push({
        yearLabel: `Y${yr}`,
        nominal: Math.round(nominal),
        real: Math.round(real),
        erosion: Math.round(Math.max(0, nominal - real)),
      });
    }
    return rows;
  }, [horizonYears, expectedReturnPct, personalInflation, monthlyContribution, baseNetWorth]);

  // Mutable refs for the WebGL loop so React state updates never recreate the canvas
  const paramsRef = useRef({
    horizonYears,
    savingsBoostPct,
    expectedReturnPct,
    personalInflation,
    cameraPreset,
    finish,
    milestones,
    activeCameraTransition: true,
  });

  useEffect(() => {
    paramsRef.current = {
      horizonYears,
      savingsBoostPct,
      expectedReturnPct,
      personalInflation,
      cameraPreset,
      finish,
      milestones,
      activeCameraTransition: paramsRef.current.cameraPreset !== cameraPreset,
    };
  }, [horizonYears, savingsBoostPct, expectedReturnPct, personalInflation, cameraPreset, finish, milestones]);

  // Keyboard shortcut 'H' to toggle HUD collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        if (document.activeElement?.tagName !== 'INPUT') {
          setDockCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (webglUnavailable) return;
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Pre-flight WebGL Capability & Software Renderer Detection
    let isSoftwareGl = false;
    let hasWebGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        probeCanvas.getContext('webgl2') ||
        probeCanvas.getContext('webgl') ||
        probeCanvas.getContext('experimental-webgl');
      if (gl && 'getParameter' in gl) {
        hasWebGl = true;
        const webgl = gl as WebGLRenderingContext;
        const ext = webgl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : webgl.RENDERER;
        const gpu = String(webgl.getParameter(param) || '');
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        webgl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      hasWebGl = false;
    }

    if (!hasWebGl) {
      setWebglFallbackReason('WebGL is disabled or unavailable in this browser.');
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 560;

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFallbackReason('WebGL context was lost; displaying 2D interactive projection.');
      setWebglUnavailable(true);
    };
    const glInit = (() => {
      let r: THREE.WebGLRenderer | null = null;
      let env: THREE.WebGLRenderTarget | null = null;
      try {
        r = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'default',
        });
        if (!r.getContext()) {
          throw new Error('WebGL context returned null.');
        }

        const sc = new THREE.Scene();
        sc.background = new THREE.Color(0x0b1120);
        sc.fog = new THREE.FogExp2(0x0b1120, 0.016);

        const cam = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
        cam.position.set(18, 13, 20);

        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.12;
        r.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
        r.setSize(width, height);
        r.shadowMap.enabled = !isSoftwareGl;
        r.shadowMap.type = THREE.PCFSoftShadowMap;

        container.innerHTML = '';
        container.appendChild(r.domElement);

        r.domElement.addEventListener('webglcontextlost', onContextLost, false);

        // 2. Studio Environment Map via RoomEnvironment + PMREMGenerator
        const pmremGenerator = new THREE.PMREMGenerator(r);
        env = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
        sc.environment = env.texture;
        pmremGenerator.dispose();
        return { renderer: r, scene: sc, camera: cam, envTarget: env };
      } catch (err) {
        try {
          env?.dispose();
          r?.dispose();
        } catch {
          // Ignore teardown failures after partial WebGL init
        }
        setWebglFallbackReason(
          err instanceof Error ? err.message : 'Unable to initialize WebGL 3D context.'
        );
        setWebglUnavailable(true);
        return null;
      }
    })();

    if (!glInit) return;
    const { renderer, scene, camera, envTarget } = glInit;

    // 3. Balanced 3-Point Studio Lighting Rig + Cool Hemisphere Fill
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.65);
    hemiLight.position.set(0, 30, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
    keyLight.position.set(14, 22, 14);
    keyLight.castShadow = !isSoftwareGl;
    const d = 16;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 60;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.1);
    rimLight.position.set(-16, 12, -14);
    scene.add(rimLight);

    // 4. OrbitControls with Damping
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 7;
    controls.maxDistance = 42;
    controls.target.set(0, 2.5, 0);

    controls.addEventListener('start', () => {
      paramsRef.current.activeCameraTransition = false;
    });

    // 5. Procedural Topographic Wealth Terrain Mesh
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    let gridTexture = createProceduralGridTexture(maxAnisotropy, paramsRef.current.finish);
    let currentFinish = paramsRef.current.finish;

    const segsX = 48;
    const segsZ = 48;
    const terrainSize = 22;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segsX, segsZ);
    terrainGeo.rotateX(-Math.PI / 2);

    const terrainMat = new THREE.MeshStandardMaterial({
      map: gridTexture,
      roughness: 0.42,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    const computeTargetHeight = (
      x: number,
      z: number,
      retPct: number,
      savPct: number,
      infPct: number
    ): number => {
      const u = (x + terrainSize / 2) / terrainSize;
      const v = (z + terrainSize / 2) / terrainSize;
      const growthFactor = (retPct / 12) * (savPct / 25);
      const compoundCurve = Math.pow(u, 1.65) * 6.2 * Math.min(Math.max(growthFactor, 0.4), 2.4);
      const inflationDrag = v * (infPct / 8) * Math.pow(u, 1.3) * 2.8;
      const ridgeWave = Math.sin(u * Math.PI * 3 + v * 2.0) * 0.22 * u;
      return Math.max(0.05, compoundCurve - inflationDrag + ridgeWave);
    };

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = computeTargetHeight(
        vx,
        vz,
        paramsRef.current.expectedReturnPct,
        paramsRef.current.savingsBoostPct,
        paramsRef.current.personalInflation
      );
      posAttr.setY(i, vy);
    }
    terrainGeo.computeVertexNormals();

    // 6. 3D TubeGeometry Wealth Trajectory Curve along the Ridge
    const buildRidgeTubeGeometry = (retPct: number, savPct: number, infPct: number) => {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 16; s++) {
        const frac = s / 16;
        const tx = -terrainSize * 0.42 + frac * (terrainSize * 0.84);
        const tz = -terrainSize * 0.25 + (1 - frac) * 2.5;
        const ty = computeTargetHeight(tx, tz, retPct, savPct, infPct) + 0.14;
        pts.push(new THREE.Vector3(tx, ty, tz));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 48, 0.08, 12, false);
    };

    const ridgeTubeMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.4,
      metalness: 0.7,
      roughness: 0.2,
    });
    const ridgeTubeMesh = new THREE.Mesh(
      buildRidgeTubeGeometry(
        paramsRef.current.expectedReturnPct,
        paramsRef.current.savingsBoostPct,
        paramsRef.current.personalInflation
      ),
      ridgeTubeMat
    );
    scene.add(ridgeTubeMesh);

    // 7. InstancedMesh for 49 Topographic Coordinate Nodes (> 20 repeated items)
    const nodeCount = 49;
    const nodeGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.16, 12);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.2,
    });
    const nodeInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeInstanced.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nodeCount * 3), 3);

    let idx = 0;
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        const wx = gx * 3.0;
        const wz = gz * 3.0;
        const wy = computeTargetHeight(
          wx,
          wz,
          paramsRef.current.expectedReturnPct,
          paramsRef.current.savingsBoostPct,
          paramsRef.current.personalInflation
        );
        _dummyObj.position.set(wx, wy + 0.08, wz);
        const s = 0.88 + ((gx + gz + 6) % 3) * 0.1;
        _dummyObj.scale.set(s, s, s);
        _dummyObj.updateMatrix();
        nodeInstanced.setMatrixAt(idx, _dummyObj.matrix);

        _scratchColor.setHSL(0.45 - (gz + 3) * 0.04, 0.8, 0.55);
        nodeInstanced.setColorAt(idx, _scratchColor);
        idx++;
      }
    }
    nodeInstanced.instanceMatrix.needsUpdate = true;
    nodeInstanced.instanceColor.needsUpdate = true;
    nodeInstanced.computeBoundingSphere();
    scene.add(nodeInstanced);

    // 8. Composite 7-Part Milestone Beacon Groups (4 Key Horizon Milestones)
    const shadowTex = createContactShadowTexture();
    const beaconColors = [0x38bdf8, 0x3b82f6, 0x10b981, 0xf59e0b];
    const beaconGroups: THREE.Group[] = [];
    const clickableMeshes: THREE.Object3D[] = [];

    for (let m = 0; m < 4; m++) {
      const frac = (m + 1) / 4;
      const bx = -terrainSize * 0.4 + frac * (terrainSize * 0.8);
      const bz = -terrainSize * 0.25 + (1 - frac) * 2.5;
      const by = computeTargetHeight(
        bx,
        bz,
        paramsRef.current.expectedReturnPct,
        paramsRef.current.savingsBoostPct,
        paramsRef.current.personalInflation
      );
      const group = buildMilestoneBeaconGroup(beaconColors[m], shadowTex, 0.7 + m * 0.35);
      group.position.set(bx, by, bz);
      group.userData = { milestoneIndex: m };
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData = { milestoneIndex: m };
          clickableMeshes.push(child);
        }
      });
      scene.add(group);
      beaconGroups.push(group);
    }

    // Raycasting for clicking a 3D Milestone Beacon
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const mIdx = hits[0].object.userData?.milestoneIndex;
        if (typeof mIdx === 'number' && paramsRef.current.milestones[mIdx]) {
          setSelectedMilestone(paramsRef.current.milestones[mIdx]);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch (err) {
        setWebglFallbackReason(
          err instanceof Error ? err.message : 'WebGL shader compilation failed.'
        );
        setWebglUnavailable(true);
        return;
      }
    }

    let disposed = false;
    const startTime = performance.now();
    let lastTime = startTime;
    let frameId = 0;
    let lastTubeParams = `${paramsRef.current.expectedReturnPct}_${paramsRef.current.savingsBoostPct}_${paramsRef.current.personalInflation}`;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext>;
      if (typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        const state = sync && gl.getSyncParameter!(sync, gl.SYNC_STATUS!);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;
      const p = paramsRef.current;

      if (p.finish !== currentFinish) {
        currentFinish = p.finish;
        const oldTex = gridTexture;
        gridTexture = createProceduralGridTexture(maxAnisotropy, currentFinish);
        terrainMat.map = gridTexture;
        terrainMat.needsUpdate = true;
        oldTex.dispose();
      }

      if (p.activeCameraTransition) {
        const preset = CAMERA_PRESETS[p.cameraPreset];
        _scratchVec3.set(preset.pos[0], preset.pos[1], preset.pos[2]);
        _scratchTarget.set(preset.target[0], preset.target[1], preset.target[2]);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _scratchVec3.x, 4.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _scratchVec3.y, 4.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _scratchVec3.z, 4.5, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _scratchTarget.x, 4.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _scratchTarget.y, 4.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _scratchTarget.z, 4.5, delta);

        if (camera.position.distanceTo(_scratchVec3) < 0.08) {
          p.activeCameraTransition = false;
        }
      }

      let terrainChanged = false;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const curY = posAttr.getY(i);
        const targetY = computeTargetHeight(vx, vz, p.expectedReturnPct, p.savingsBoostPct, p.personalInflation);
        if (Math.abs(curY - targetY) > 0.005) {
          posAttr.setY(i, THREE.MathUtils.damp(curY, targetY, 6.0, delta));
          terrainChanged = true;
        }
      }
      if (terrainChanged) {
        posAttr.needsUpdate = true;
        terrainGeo.computeVertexNormals();
      }

      const curTubeKey = `${p.expectedReturnPct}_${p.savingsBoostPct}_${p.personalInflation}`;
      if (curTubeKey !== lastTubeParams) {
        lastTubeParams = curTubeKey;
        const oldTubeGeo = ridgeTubeMesh.geometry;
        ridgeTubeMesh.geometry = buildRidgeTubeGeometry(p.expectedReturnPct, p.savingsBoostPct, p.personalInflation);
        oldTubeGeo.dispose();
      }

      let nIdx = 0;
      for (let gx = -3; gx <= 3; gx++) {
        for (let gz = -3; gz <= 3; gz++) {
          const wx = gx * 3.0;
          const wz = gz * 3.0;
          const wy = computeTargetHeight(wx, wz, p.expectedReturnPct, p.savingsBoostPct, p.personalInflation);
          nodeInstanced.getMatrixAt(nIdx, _scratchMatrix);
          _scratchMatrix.decompose(_dummyObj.position, _dummyObj.quaternion, _dummyObj.scale);
          _dummyObj.position.y = THREE.MathUtils.damp(_dummyObj.position.y, wy + 0.08, 6.0, delta);
          _dummyObj.updateMatrix();
          nodeInstanced.setMatrixAt(nIdx, _dummyObj.matrix);
          nIdx++;
        }
      }
      nodeInstanced.instanceMatrix.needsUpdate = true;

      for (let m = 0; m < beaconGroups.length; m++) {
        const grp = beaconGroups[m];
        const targetY = computeTargetHeight(
          grp.position.x,
          grp.position.z,
          p.expectedReturnPct,
          p.savingsBoostPct,
          p.personalInflation
        );
        grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 6.0, delta);

        const orbitRing = grp.getObjectByName('orbitRing');
        if (orbitRing) {
          orbitRing.rotation.z = elapsed * 0.9 + m;
        }
        const crown = grp.getObjectByName('crown');
        if (crown) {
          crown.rotation.y = elapsed * 0.6 + m * 0.5;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      gridTexture.dispose();
      shadowTex.dispose();
      try {
        envTarget?.dispose();
      } catch {
        // ignore
      }
      terrainGeo.dispose();
      terrainMat.dispose();
      ridgeTubeMesh.geometry.dispose();
      ridgeTubeMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      for (const grp of beaconGroups) {
        grp.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((mat) => mat.dispose());
            } else {
              mesh.material?.dispose();
            }
          }
        });
      }
      try {
        renderer?.dispose();
        renderer?.forceContextLoss();
      } catch {
        // Ignore teardown failures if WebGL context is already lost
      }
    };
  }, [webglUnavailable]);

  const finalMilestone = milestones[milestones.length - 1];
  const activeInspect = selectedMilestone || finalMilestone;

  return (
    <div
      className={`relative w-full ${
        compact ? 'h-[580px]' : 'h-[calc(100vh-76px)] min-h-[620px]'
      } rounded-xl overflow-hidden border border-slate-800 bg-[#0b1120]`}
    >
      {/* Isolated WebGL Canvas Mount Container OR Graceful 2D Recharts Fallback */}
      {webglUnavailable ? (
        <div className="w-full h-full flex flex-col justify-between p-5 pt-48 pb-32">
          <div className="w-full flex-1 min-h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projectionSeries2D} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="nominalGrad2D" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="realGrad2D" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" strokeOpacity={0.45} />
                <XAxis dataKey="yearLabel" tick={{ fontSize: 11, fill: '#94a3b8' }} minTickGap={16} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  tickFormatter={(v) => formatAxisCurrency(Number(v), currency, fxUsdToInr)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1426',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value), currency, fxUsdToInr),
                    name === 'nominal' ? 'Nominal Wealth' : 'Real (Inflation-Adjusted)',
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }}
                  formatter={(value) =>
                    value === 'nominal' ? 'Nominal Projection' : 'Real Purchasing Power'
                  }
                />
                <Area
                  type="monotone"
                  dataKey="nominal"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fill="url(#nominalGrad2D)"
                />
                <Area
                  type="monotone"
                  dataKey="real"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#realGrad2D)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {webglFallbackReason && (
            <p className="text-[11px] text-slate-400 text-center mt-2">
              2D Projection Mode active ({webglFallbackReason})
            </p>
          )}
        </div>
      ) : (
        <div ref={canvasMountRef} className="w-full h-full" />
      )}

      {/* Minimal Top-Left Spec & Telemetry Header Overlay (No backdrop-filter over WebGL) */}
      <div className="absolute top-4 left-4 z-10 pointer-events-auto max-w-md bg-[#0f172a]/95 border border-slate-800 rounded-lg px-4 py-3 shadow-lg">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-white tracking-tight">
            {webglUnavailable ? 'Wealth Trajectory Projection (2D)' : '3D Wealth Trajectory Terrain'}
          </h2>
          {setActivePage && (
            <button
              onClick={() => setActivePage(compact ? 'trajectory3d' : 'dashboard')}
              className="text-xs font-medium text-slate-200 hover:text-white px-2.5 py-1 rounded bg-slate-800 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {compact ? (webglUnavailable ? 'Full Screen View' : 'Full Screen 3D View') : 'Back to Dashboard'}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 mt-1">
          {useHypotheticalBaseline && !hasRealBase
            ? `Hypothetical Preview: Net Worth (${formatCurrency(baseNetWorth, currency, fxUsdToInr)}) and Inflation (${personalInflation.toFixed(1)}% YoY).`
            : `Workspace Net Worth: ${formatCurrency(baseNetWorth, currency, fxUsdToInr)} | ${
                data.personalInflation > 0
                  ? `Personal Inflation: ${personalInflation.toFixed(1)}% YoY`
                  : data.nationalAverageInflation != null
                    ? `India CPI (Ref): ${personalInflation.toFixed(1)}% YoY`
                    : `Personal Inflation: 0.0% YoY`
              }. ${webglUnavailable ? '2D projection active.' : 'Click any 3D beacon to inspect.'}`}
        </p>
        {!hasRealBase && (
          <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-amber-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useHypotheticalBaseline}
              onChange={(e) => setUseHypotheticalBaseline(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-amber-500 focus:ring-amber-500"
            />
            <span>Preview with hypothetical baseline ({formatCurrency(250000, currency, fxUsdToInr)} net worth)</span>
          </label>
        )}

        <div className="grid grid-cols-3 gap-3 mt-3 pt-2.5 border-t border-slate-800/80 font-mono tabular-nums">
          <div>
            <span className="block text-[11px] text-slate-400">Year {activeInspect.year} Real Value</span>
            <span className="text-sm font-bold text-emerald-400">
              {formatCurrency(activeInspect.realWealth, currency, fxUsdToInr)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-400">Nominal Projection</span>
            <span className="text-sm font-bold text-sky-400">
              {formatCurrency(activeInspect.nominalWealth, currency, fxUsdToInr)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-400">Inflation Drag</span>
            <span className="text-sm font-bold text-amber-400">
              -{formatCurrency(activeInspect.erosionLoss, currency, fxUsdToInr)}
            </span>
          </div>
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Clutter, No backdrop-filter) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 bottom-4 z-10 pointer-events-auto w-[94%] max-w-[920px] transition-transform duration-200"
        style={{
          transform: dockCollapsed ? 'translate(-50%, calc(100% - 34px))' : 'translate(-50%, 0)',
        }}
      >
        <div className="flex justify-center mb-1.5">
          <button
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="px-3.5 py-1 text-xs font-semibold text-slate-200 bg-[#0f172a] hover:bg-slate-800 border border-slate-700 rounded-md shadow transition-colors whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? '▴ Show Controls (H)' : '▾ Hide Controls (H)'}
          </button>
        </div>

        <div className="bg-[#0f172a]/95 border border-slate-800 rounded-xl p-4 shadow-2xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            {/* Horizon Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-medium">Projection Horizon</span>
                <span className="font-mono tabular-nums text-sky-400 font-semibold">{horizonYears} Years</span>
              </div>
              <input
                type="range"
                min={5}
                max={35}
                step={5}
                value={horizonYears}
                onChange={(e) => {
                  setHorizonYears(Number(e.target.value));
                  setSelectedMilestone(null);
                }}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            {/* Monthly Savings Rate Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-medium">Monthly Savings Rate</span>
                <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                  {savingsBoostPct}% ({formatCurrency(monthlyContribution, currency, fxUsdToInr)}/mo)
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={savingsBoostPct}
                onChange={(e) => {
                  setSavingsBoostPct(Number(e.target.value));
                  setSelectedMilestone(null);
                }}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Expected Return Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-medium">Expected Portfolio CAGR</span>
                <span className="font-mono tabular-nums text-amber-400 font-semibold">{expectedReturnPct}% p.a.</span>
              </div>
              <input
                type="range"
                min={6}
                max={20}
                step={1}
                value={expectedReturnPct}
                onChange={(e) => {
                  setExpectedReturnPct(Number(e.target.value));
                  setSelectedMilestone(null);
                }}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          {!webglUnavailable && (
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-slate-800/80">
              {/* Camera Presets */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400 mr-1">Camera:</span>
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'ridge', label: 'Inflation Ridge' },
                    { id: 'peak', label: 'Horizon Peak' },
                    { id: 'topdown', label: 'Contour Map' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => setCameraPreset(preset.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      cameraPreset === preset.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Surface Finish Selector */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400 mr-1">Surface:</span>
                {(
                  [
                    { id: 'obsidian', label: 'Obsidian Slate' },
                    { id: 'titanium', label: 'Brushed Titanium' },
                    { id: 'emerald', label: 'Emerald Matrix' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setFinish(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      finish === item.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WealthTrajectory3D;
