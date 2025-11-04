import { create } from "zustand";
import { persist } from "zustand/middleware";

export type GraphicsPreset = "low" | "medium" | "high";

export type Keybinds = {
  forward: string;
  backward: string;
  left: string;
  right: string;
  dash: string;
  sprint: string;
  pause: string;
};

export type GameSettings = {
  graphics: GraphicsPreset;
  fxaa: boolean;
  bloom: boolean;
  vignette: boolean;
  volume: number;
  muted: boolean;
  keybinds: Keybinds;
};

export type AccessibilitySettings = {
  reducedMotion: boolean;
  colorSafeMode: boolean;
  captions: boolean;
};

export type RunSummary = {
  time: number;
  pearls: number;
  bestStreak: number;
  hits: number;
  score: number;
  grade: "S" | "A" | "B" | "C" | "D";
};

export type GameState = {
  score: number;
  pearls: number;
  lives: number;
  oxygen: number;
  oxygenMax: number;
  stamina: number;
  staminaMax: number;
  multiplier: number;
  streak: number;
  bestStreak: number;
  timeElapsed: number;
  paused: boolean;
  inResults: boolean;
  hits: number;
  bestScore: number;
  runSummary?: RunSummary;
  progress: number;
  settings: GameSettings;
  accessibility: AccessibilitySettings;
  actions: {
    resetRun: () => void;
    addPearl: (value: number, withinStreak: boolean) => void;
    loseLife: () => void;
    applyHit: () => void;
    spendStamina: (amount: number) => void;
    regenStamina: (amount: number) => void;
    drainOxygen: (amount: number) => void;
    refillOxygen: (amount: number) => void;
    tickTime: (delta: number) => void;
    setPaused: (value: boolean) => void;
    showResults: (summary: RunSummary) => void;
    updateSettings: (settings: Partial<GameSettings>) => void;
    updateAccessibility: (settings: Partial<AccessibilitySettings>) => void;
    updateKeybind: (action: keyof Keybinds, value: string) => void;
    setProgress: (value: number) => void;
  };
};

const INITIAL_LIVES = 3;
const INITIAL_OXYGEN = 100;
const INITIAL_STAMINA = 100;

const defaultKeybinds: Keybinds = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  dash: "Space",
  sprint: "ShiftLeft",
  pause: "Escape",
};

const defaultSettings: GameSettings = {
  graphics: "high",
  fxaa: true,
  bloom: true,
  vignette: true,
  volume: 0.8,
  muted: false,
  keybinds: defaultKeybinds,
};

const defaultAccessibility: AccessibilitySettings = {
  reducedMotion: false,
  colorSafeMode: false,
  captions: false,
};

const baseState = (): Omit<GameState, "actions" | "settings" | "accessibility"> => ({
  score: 0,
  pearls: 0,
  lives: INITIAL_LIVES,
  oxygen: INITIAL_OXYGEN,
  oxygenMax: INITIAL_OXYGEN,
  stamina: INITIAL_STAMINA,
  staminaMax: INITIAL_STAMINA,
  multiplier: 1,
  streak: 0,
  bestStreak: 0,
  timeElapsed: 0,
  paused: false,
  inResults: false,
  hits: 0,
  bestScore: 0,
  runSummary: undefined,
  progress: 0,
});

export const useGameStore = create<GameState>()(
  persist(
    (set, _get) => ({
      ...baseState(),
      settings: defaultSettings,
      accessibility: defaultAccessibility,
      actions: {
        resetRun: () =>
          set((state) => ({
            ...baseState(),
            bestScore: state.bestScore,
            settings: state.settings,
            accessibility: state.accessibility,
          })),
        addPearl: (value, withinStreak) =>
          set((state) => {
            const streak = withinStreak ? state.streak + 1 : 1;
            const multiplier = Math.min(5, withinStreak ? state.multiplier + 0.1 : 1);
            const scoreDelta = value * multiplier;
            const pearlTotal = state.pearls + value;
            const bestStreak = Math.max(state.bestStreak, streak);
            const score = state.score + scoreDelta;
            const bestScore = Math.max(state.bestScore, score);
            return {
              ...state,
              pearls: pearlTotal,
              streak,
              multiplier,
              score,
              bestStreak,
              bestScore,
            };
          }),
        loseLife: () =>
          set((state) => ({
            ...state,
            lives: Math.max(0, state.lives - 1),
          })),
        applyHit: () =>
          set((state) => ({
            ...state,
            hits: state.hits + 1,
            multiplier: 1,
            streak: 0,
          })),
        spendStamina: (amount) =>
          set((state) => ({
            ...state,
            stamina: Math.max(0, state.stamina - amount),
          })),
        regenStamina: (amount) =>
          set((state) => ({
            ...state,
            stamina: Math.min(state.staminaMax, state.stamina + amount),
          })),
        drainOxygen: (amount) =>
          set((state) => ({
            ...state,
            oxygen: Math.max(0, state.oxygen - amount),
          })),
        refillOxygen: (amount) =>
          set((state) => ({
            ...state,
            oxygen: Math.min(state.oxygenMax, state.oxygen + amount),
          })),
        tickTime: (delta) =>
          set((state) => ({
            ...state,
            timeElapsed: state.timeElapsed + delta,
          })),
        setPaused: (value) =>
          set((state) => ({
            ...state,
            paused: value,
          })),
        showResults: (summary) =>
          set((state) => ({
            ...state,
            inResults: true,
            paused: true,
            runSummary: summary,
            bestScore: Math.max(state.bestScore, summary.score),
          })),
        updateSettings: (settings) =>
          set((state) => ({
            ...state,
            settings: {
              ...state.settings,
              ...settings,
              keybinds: {
                ...state.settings.keybinds,
                ...(settings.keybinds ?? {}),
              },
            },
          })),
        updateAccessibility: (settings) =>
          set((state) => ({
            ...state,
            accessibility: {
              ...state.accessibility,
              ...settings,
            },
          })),
        updateKeybind: (action, value) =>
          set((state) => ({
            ...state,
            settings: {
              ...state.settings,
              keybinds: {
                ...state.settings.keybinds,
                [action]: value,
              },
            },
          })),
        setProgress: (value) =>
          set((state) => ({
            ...state,
            progress: Math.min(1, Math.max(0, value)),
          })),
      },
    }),
    {
      name: "mermaid-runner-store",
      partialize: (state) => ({
        bestScore: state.bestScore,
        settings: state.settings,
        accessibility: state.accessibility,
        runSummary: state.runSummary,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.paused = false;
        state.inResults = false;
        state.timeElapsed = 0;
        state.oxygen = INITIAL_OXYGEN;
        state.oxygenMax = INITIAL_OXYGEN;
        state.stamina = INITIAL_STAMINA;
        state.staminaMax = INITIAL_STAMINA;
        state.lives = INITIAL_LIVES;
        state.score = 0;
        state.pearls = 0;
        state.multiplier = 1;
        state.streak = 0;
        state.bestStreak = 0;
        state.hits = 0;
      },
    },
  ),
);

export const useSettings = () => useGameStore((state) => state.settings);
export const useAccessibility = () => useGameStore((state) => state.accessibility);
export const useGameActions = () => useGameStore((state) => state.actions);
