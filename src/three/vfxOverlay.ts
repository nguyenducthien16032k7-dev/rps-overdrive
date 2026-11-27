import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { HITSTOP_DURATION_MS } from '../engine/constants';
import { disposeObject3D } from './toonMaterials';

const BASE_CAM_Z = 8;
const DOLLY_TARGET_Z = 6.35;
const DOLLY_DURATION_MS = 150;

export interface ActiveSkillRunner {
  durationMs: number;
  root: THREE.Group;
  update(progress: number, dtSec: number): void;
}

export interface VfxDebugState {
  active: boolean;
  bloomEnabled: boolean;
  cameraZ: number;
  objectsInScene: number;
  drawCalls: number;
}

export class VfxOverlay {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rimLight: THREE.DirectionalLight;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private activeRoot: THREE.Group | null = null;
  private rafId: number | null = null;
  private isLoopActive = false;

  private hitstopRemainingMs = 0;
  private shakeIntensity = 0;
  private currentCamZ = BASE_CAM_Z;
  private shakeDomHandler: ((dx: number, dy: number, active: boolean) => void) | null = null;
  private hitstopDomHandler: ((frozen: boolean) => void) | null = null;

  private bulletTimeActive = false;
  private bulletTimeUpdateFn: ((elapsedSec: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      100,
    );
    this.camera.position.set(0, 0, BASE_CAM_Z);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(4, 6, 7);
    const rimLight = new THREE.DirectionalLight(0x00f0ff, 1.15);
    rimLight.position.set(-5, -3, 4);
    this.rimLight = rimLight;
    this.scene.add(ambient, keyLight, rimLight);

    // Post-processing composer with alpha-preserving UnrealBloomPass (disabled when idle)
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera, null, new THREE.Color(0x000000), 0);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.92, 0.55, 0.58);
    this.configureTransparentBloom(this.bloomPass);
    this.bloomPass.enabled = false;
    const outputPass = new OutputPass();

    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Pre-compile UnrealBloomPass / OutputPass shaders once on startup so first Skill has zero stutter,
    // then disable bloom and render one clean transparent frame to remain idle.
    this.bloomPass.enabled = true;
    this.composer.render();
    this.bloomPass.enabled = false;
    this.renderer.render(this.scene, this.camera);
  }

  private configureTransparentBloom(bloomPass: UnrealBloomPass): void {
    // Preserve transparent background alpha while still compositing additive neon halos
    const blendMat = (bloomPass as unknown as { blendMaterial?: THREE.ShaderMaterial }).blendMaterial;
    if (!blendMat) return;
    blendMat.blending = THREE.CustomBlending;
    blendMat.blendEquation = THREE.AddEquation;
    blendMat.blendSrc = THREE.OneFactor;
    blendMat.blendDst = THREE.OneFactor;
    blendMat.blendEquationAlpha = THREE.AddEquation;
    blendMat.blendSrcAlpha = THREE.OneFactor;
    blendMat.blendDstAlpha = THREE.OneFactor;
    blendMat.fragmentShader = `
      uniform float opacity;
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        vec4 texel = texture2D(tDiffuse, vUv);
        float peak = max(texel.r, max(texel.g, texel.b));
        gl_FragColor = vec4(texel.rgb * opacity, clamp(peak * opacity, 0.0, 1.0));
      }
    `;
    blendMat.needsUpdate = true;
  }

  public setDomFeelHandlers(
    onShake: (dx: number, dy: number, active: boolean) => void,
    onHitstop: (frozen: boolean) => void,
  ): void {
    this.shakeDomHandler = onShake;
    this.hitstopDomHandler = onHitstop;
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  public getDebugState(): VfxDebugState {
    return {
      active: this.isLoopActive,
      bloomEnabled: this.bloomPass.enabled,
      cameraZ: Number(this.camera.position.z.toFixed(2)),
      objectsInScene: this.activeRoot ? this.activeRoot.children.length : 0,
      drawCalls: this.renderer.info.render.calls,
    };
  }

  public setSkillRimColor(color?: THREE.ColorRepresentation): void {
    this.rimLight.color.set(color ?? 0x00f0ff);
  }

  public triggerHitstopAndShake(shakeStrength = 14): void {
    this.hitstopRemainingMs = HITSTOP_DURATION_MS;
    this.shakeIntensity = shakeStrength;
    this.hitstopDomHandler?.(true);
  }

  private updateCameraDolly(elapsedMs: number): void {
    const t = Math.min(1, elapsedMs / DOLLY_DURATION_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    this.currentCamZ = THREE.MathUtils.lerp(BASE_CAM_Z, DOLLY_TARGET_Z, eased);
    this.camera.position.z = this.currentCamZ;
  }

  private renderActiveFrame(): void {
    if (this.bloomPass.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public playRunner(
    runner: ActiveSkillRunner,
    impactAtProgress: number,
    onImpact: () => void,
  ): Promise<void> {
    this.stopAndClear();

    this.activeRoot = runner.root;
    this.scene.add(this.activeRoot);
    this.isLoopActive = true;
    this.bloomPass.enabled = true;
    this.currentCamZ = BASE_CAM_Z;
    this.camera.position.z = BASE_CAM_Z;

    return new Promise((resolve) => {
      let lastTs = performance.now();
      let elapsedMs = 0;
      let impactFired = false;

      const step = (now: number) => {
        if (!this.isLoopActive) return;
        const rawDtMs = Math.max(0, Math.min(50, now - lastTs));
        lastTs = now;

        if (this.hitstopRemainingMs > 0) {
          this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - rawDtMs);
          if (this.hitstopRemainingMs <= 0) {
            this.hitstopDomHandler?.(false);
          }
          // Freeze VFX progression during 90ms hitstop, still render frozen frame
          this.renderActiveFrame();
          this.rafId = requestAnimationFrame(step);
          return;
        }

        elapsedMs += rawDtMs;
        const progress = Math.min(1, elapsedMs / runner.durationMs);

        if (!impactFired && progress >= impactAtProgress) {
          impactFired = true;
          onImpact();
        }

        this.updateCameraDolly(elapsedMs);
        runner.update(progress, rawDtMs / 1000);
        this.applyCameraAndDomShake(rawDtMs / 1000);
        this.renderActiveFrame();

        if (progress >= 1) {
          this.stopAndClear();
          resolve();
          return;
        }

        this.rafId = requestAnimationFrame(step);
      };

      this.rafId = requestAnimationFrame(step);
    });
  }

  public startPersistentLoop(
    root: THREE.Group,
    updateFn: (elapsedSec: number) => void,
  ): void {
    this.stopAndClear();
    this.activeRoot = root;
    this.scene.add(root);
    this.bulletTimeActive = true;
    this.bulletTimeUpdateFn = updateFn;
    this.isLoopActive = true;
    this.bloomPass.enabled = true;
    this.currentCamZ = BASE_CAM_Z;
    this.camera.position.z = BASE_CAM_Z;

    const startTs = performance.now();
    let lastTs = startTs;

    const step = (now: number) => {
      if (!this.isLoopActive || !this.bulletTimeActive) return;
      const dtSec = Math.max(0, Math.min(0.05, (now - lastTs) / 1000));
      lastTs = now;
      const elapsedMs = Math.max(0, now - startTs);
      const elapsedSec = elapsedMs / 1000;

      this.updateCameraDolly(elapsedMs);
      this.bulletTimeUpdateFn?.(elapsedSec);
      this.applyCameraAndDomShake(dtSec);
      this.renderActiveFrame();
      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  public stopAndClear(): void {
    this.bulletTimeActive = false;
    this.bulletTimeUpdateFn = null;
    this.isLoopActive = false;
    this.bloomPass.enabled = false;
    this.hitstopRemainingMs = 0;
    this.shakeIntensity = 0;
    this.currentCamZ = BASE_CAM_Z;
    this.hitstopDomHandler?.(false);
    this.shakeDomHandler?.(0, 0, false);

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.activeRoot) {
      this.scene.remove(this.activeRoot);
      disposeObject3D(this.activeRoot);
      this.activeRoot = null;
    }

    this.camera.position.set(0, 0, BASE_CAM_Z);
    this.camera.rotation.set(0, 0, 0);
    this.rimLight.color.set(0x00f0ff);
    // Clear framebuffer directly to transparent without postprocessing overhead
    this.renderer.render(this.scene, this.camera);
    void this.canvas;
  }

  private applyCameraAndDomShake(dtSec: number): void {
    if (this.shakeIntensity > 0.2) {
      const dx = (Math.random() * 2 - 1) * this.shakeIntensity;
      const dy = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.camera.position.set(dx * 0.025, dy * 0.025, this.currentCamZ);
      this.camera.rotation.z = (Math.random() * 2 - 1) * this.shakeIntensity * 0.0025;
      this.shakeDomHandler?.(dx, dy, true);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dtSec * 48);
    } else if (this.shakeIntensity > 0) {
      this.shakeIntensity = 0;
      this.camera.position.set(0, 0, this.currentCamZ);
      this.camera.rotation.z = 0;
      this.shakeDomHandler?.(0, 0, false);
    }
  }
}
