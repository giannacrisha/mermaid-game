import { Clock, PerspectiveCamera, Scene, Uniform, Vector2, Vector3, WebGLRenderer } from "three";
import { EffectComposer, RenderPass, EffectPass, BloomEffect, FXAAEffect, VignetteEffect, Effect, BlendFunction } from "postprocessing";
import { Howl, Howler } from "howler";
import type { HowlOptions } from "howler";
import { CollectibleManager } from "./collectibles";
import { ObstacleManager } from "./obstacles";
import { CurrentManager } from "./currents";
import { WorldManager } from "./world";
import { PlayerController } from "./player";
import { inputManager } from "./input";
import { useGameStore } from "@/state/gameStore";
import type { AccessibilitySettings, GameSettings, RunSummary } from "@/state/gameStore";
import { gameBridge } from "./uiBridge";
import waterFragment from "./shaders/water.frag.glsl?raw";
import waterVertex from "./shaders/water.vert.glsl?raw";

export type GameSceneController = {
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

const MAX_DELTA = 1 / 45;
const TIME_LIMIT = 240; // seconds

type SfxName = "swim" | "collect" | "hit" | "current";
const SILENCE_DATA_URI = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";

class AudioManager {
  private ambience?: Howl;
  private sfx: Record<SfxName, Howl> = {} as Record<SfxName, Howl>;
  private muted = false;
  private volume = 0.8;

  constructor() {
    Howler.autoUnlock = true;
    this.loadSounds();
    this.syncWithSettings();
  }

  private loadSounds() {
    this.ambience = this.createHowl("/audio/ambience.mp3", { loop: true, volume: 0.4 });
    this.sfx.swim = this.createHowl("/audio/swim.wav", { volume: 0.5 });
    this.sfx.collect = this.createHowl("/audio/collect.wav", { volume: 0.8 });
    this.sfx.hit = this.createHowl("/audio/hit.wav", { volume: 0.7 });
    this.sfx.current = this.createHowl("/audio/current.wav", { volume: 0.6 });
  }

  private createHowl(src: string, options: Partial<HowlOptions>) {
    return new Howl({ src: [src, SILENCE_DATA_URI], preload: true, ...options });
  }

  syncWithSettings() {
    const settings = useGameStore.getState().settings;
    this.volume = settings.volume;
    this.muted = settings.muted;
    Howler.mute(this.muted);
    Howler.volume(this.volume);
    if (!this.muted) {
      this.ambience?.play();
    }
  }

  play(name: SfxName) {
    if (this.muted) return;
    this.sfx[name]?.play();
  }

  updateAmbient(inCurrent: boolean) {
    if (!this.ambience) return;
    const targetVolume = inCurrent ? Math.min(1, this.volume * 1.1) : this.volume * 0.6;
    this.ambience.volume(targetVolume);
  }

  dispose() {
    Object.values(this.sfx).forEach((sound) => sound.unload());
    this.ambience?.unload();
  }
}

class GameScene implements GameSceneController {
  private renderer: WebGLRenderer;
  private composer: EffectComposer;
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private clock = new Clock();
  private animationFrame?: number;
  private paused = false;
  private disposed = false;
  private container: HTMLElement;
  private collectibles: CollectibleManager;
  private obstacles: ObstacleManager;
  private currents: CurrentManager;
  private world: WorldManager;
  private player: PlayerController;
  private waterEffect: WaterSurfaceEffect | null = null;
  private bloomEffect: BloomEffect;
  private fxaaEffect: FXAAEffect;
  private vignetteEffect: VignetteEffect;
  private audio = new AudioManager();
  private actions = useGameStore.getState().actions;
  private resizeObserver: ResizeObserver;
  private reachedResults = false;
  private inCurrent = false;
  private wasInCurrent = false;
  private waterPass?: EffectPass;

  private unsubscribeSettings = useGameStore.subscribe((state, prev) => {
    if (prev && state.settings === prev.settings) return;
    inputManager.updateKeybinds(state.settings.keybinds);
    this.audio.syncWithSettings();
    this.applySettings(state.settings);
  });

  private unsubscribeAccessibility = useGameStore.subscribe((state, prev) => {
    if (prev && state.accessibility === prev.accessibility) return;
    this.applyAccessibility(state.accessibility);
  });

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = "srgb";
    container.appendChild(this.renderer.domElement);

    this.camera = new PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 400);
    this.camera.position.set(0, 1.5, -5);

    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomEffect = new BloomEffect({ intensity: 0.6, luminanceThreshold: 0.4, radius: 0.85 });
    this.fxaaEffect = new FXAAEffect();
    this.vignetteEffect = new VignetteEffect({ darkness: 0.6 });
    const effectPass = new EffectPass(this.camera, this.bloomEffect, this.fxaaEffect, this.vignetteEffect);
    this.composer.addPass(effectPass);

    if (this.renderer.capabilities.isWebGL2) {
      this.waterEffect = new WaterSurfaceEffect();
      this.waterPass = new EffectPass(this.camera, this.waterEffect);
      this.waterPass.renderToScreen = true;
      this.composer.addPass(this.waterPass);
    }

    this.collectibles = new CollectibleManager(this.scene);
    this.obstacles = new ObstacleManager(this.scene);
    this.currents = new CurrentManager(this.scene);
    this.world = new WorldManager(this.scene, this.collectibles, this.obstacles, this.currents);
    this.player = new PlayerController(this.camera);
    this.scene.add(this.player.group);

    const initialState = useGameStore.getState();
    this.applySettings(initialState.settings);
    this.applyAccessibility(initialState.accessibility);
    this.audio.syncWithSettings();

    this.world.reset();
    this.player.reset();
    this.actions.resetRun();
    inputManager.connect();
    this.registerPauseHandler();
    gameBridge.on("restart", this.onRestart);
    gameBridge.on("resume", this.onResume);
    gameBridge.on("pause", this.onPause);

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener("resize", this.onResize);

    this.loop();
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame ?? 0);
    this.unsubscribeSettings();
    this.unsubscribeAccessibility();
    this.resizeObserver.disconnect();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    gameBridge.off("restart", this.onRestart);
    gameBridge.off("resume", this.onResume);
    gameBridge.off("pause", this.onPause);
    inputManager.disconnect();
    this.audio.dispose();
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
  }

  private loop = () => {
    if (this.disposed) return;
    this.animationFrame = requestAnimationFrame(this.loop);
    const delta = this.paused ? 0 : Math.min(MAX_DELTA, this.clock.getDelta());
    if (!this.paused) {
      this.update(delta);
    }
    this.composer.render(delta);
  };

  private update(delta: number) {
    const state = useGameStore.getState();
    if (state.inResults) {
      this.paused = true;
      return;
    }

    const currentState = this.currents.evaluate(this.player.collider);
    const capsule = this.player.update({ delta, currents: currentState.force, currentBoost: currentState.boost });
    this.player.updateMixer(delta);
    this.inCurrent = currentState.inCurrent;
    if (this.inCurrent) {
      this.actions.refillOxygen(18 * delta);
    }

    this.collectibles.update(
      capsule,
      delta,
      (value, withinStreak) => {
        this.actions.addPearl(value, withinStreak);
        this.audio.play("collect");
      },
      this.player.group.position.z - 8,
    );

    this.obstacles.update(
      capsule,
      (_type) => {
        this.actions.applyHit();
        this.actions.loseLife();
        this.audio.play("hit");
        this.player.velocity.z *= 0.6;
      },
      this.player.group.position.z - 8,
    );

    this.world.update(this.player.group.position.z);
    this.actions.tickTime(delta);
    const totalLength = this.world.getTotalLength();
    const progress = totalLength > 0 ? this.player.group.position.z / totalLength : 0;
    this.actions.setProgress(progress);

    this.audio.updateAmbient(this.inCurrent);
    if (this.inCurrent && !this.wasInCurrent) {
      this.audio.play("current");
    }
    this.wasInCurrent = this.inCurrent;

    if (state.oxygen <= 0 || state.lives <= 0 || state.timeElapsed > TIME_LIMIT) {
      this.completeRun(false);
    } else if (!this.reachedResults && this.player.group.position.z >= this.world.getTotalLength() + 12) {
      const surfaced = this.player.group.position.y > 1.5;
      if (surfaced) {
        this.completeRun(true);
      }
    }
  }

  private completeRun(success: boolean) {
    if (this.reachedResults) return;
    this.reachedResults = true;
    const state = useGameStore.getState();
    const grade = success
      ? state.hits === 0
        ? "S"
        : state.hits <= 2
          ? "A"
          : state.hits <= 4
            ? "B"
            : "C"
      : "D";
    const summary: RunSummary = {
      time: state.timeElapsed,
      pearls: state.pearls,
      bestStreak: state.bestStreak,
      hits: state.hits,
      score: state.score,
      grade,
    };
    this.actions.showResults(summary);
    this.paused = true;
  }

  private registerPauseHandler() {
    window.addEventListener("keydown", this.onKeyDown);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const pauseKey = useGameStore.getState().settings.keybinds.pause;
    if (event.code === pauseKey) {
      const next = !useGameStore.getState().paused;
      this.actions.setPaused(next);
      this.setPaused(next);
    }
  };

  private onResize = () => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.waterEffect?.setResolution(width, height);
  };

  private onRestart = () => {
    this.restart();
  };

  private onResume = () => {
    this.actions.setPaused(false);
    this.setPaused(false);
  };

  private onPause = () => {
    this.actions.setPaused(true);
    this.setPaused(true);
  };

  private restart() {
    this.reachedResults = false;
    this.inCurrent = false;
    this.wasInCurrent = false;
    this.world.reset();
    this.player.reset();
    this.actions.resetRun();
    this.setPaused(false);
    this.clock = new Clock();
    this.clock.getDelta();
  }

  private applySettings(settings: GameSettings) {
    this.bloomEffect.blendMode.opacity.value = settings.bloom ? 1 : 0;
    this.fxaaEffect.blendMode.opacity.value = settings.fxaa ? 1 : 0;
    this.vignetteEffect.blendMode.opacity.value = settings.vignette ? 1 : 0;
  }

  private applyAccessibility(accessibility: AccessibilitySettings) {
    this.collectibles.setColorSafeMode(accessibility.colorSafeMode);
    this.obstacles.setColorSafeMode(accessibility.colorSafeMode);
    if (this.waterEffect && this.waterPass) {
      this.waterPass.enabled = !accessibility.reducedMotion;
      this.waterEffect.setReducedMotion(accessibility.reducedMotion);
    }
  }
}

class WaterSurfaceEffect extends Effect {
  private time = 0;
  private reducedMotion = false;
  private resolution = new Vector2(1, 1);

  constructor() {
    super("WaterSurfaceEffect", waterFragment, {
      vertexShader: waterVertex,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<any>>([
        ["uTime", new Uniform(0)],
        ["uResolution", new Uniform(new Vector2(1, 1))],
        ["uShallowColor", new Uniform(new Vector3(0.078, 0.392, 0.584))],
        ["uDeepColor", new Uniform(new Vector3(0.015, 0.082, 0.188))],
        ["uAberration", new Uniform(0.0018)],
      ]),
    });
  }

  override update(_renderer: WebGLRenderer, _inputBuffer: unknown, deltaTime: number) {
    this.time += (this.reducedMotion ? 0.1 : 1) * deltaTime;
    const timeUniform = this.uniforms.get("uTime") as Uniform<number> | undefined;
    if (timeUniform) {
      timeUniform.value = this.time;
    }
    const resolutionUniform = this.uniforms.get("uResolution") as Uniform<Vector2> | undefined;
    if (resolutionUniform) {
      resolutionUniform.value.copy(this.resolution);
    }
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
  }

  setResolution(width: number, height: number) {
    this.resolution.set(width, height);
  }
}

export function createGameScene(container: HTMLDivElement): GameSceneController {
  if (!isWebGLAvailable()) {
    container.classList.add("fallback-container");
    container.innerHTML = `
      <div class="fallback-overlay">
        <h2>Mermaid Runner</h2>
        <p>Your browser does not support WebGL. Enjoy a lightweight preview.</p>
        <div class="fallback-preview">
          <div class="fallback-mermaid"></div>
          <div class="fallback-waves"></div>
        </div>
        <button type="button" class="fallback-button">Play lightweight mode</button>
      </div>
    `;
    return {
      setPaused: () => undefined,
      dispose: () => {
        container.innerHTML = "";
      },
    };
  }
  return new GameScene(container);
}

function isWebGLAvailable(): boolean {
  const canvas = document.createElement("canvas");
  const gl2 = canvas.getContext("webgl2");
  const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
  return !!(gl2 || gl);
}
