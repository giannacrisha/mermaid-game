import { Vector2 } from "three";
import type { Keybinds } from "@/state/gameStore";

export type InputSample = {
  lateral: number;
  vertical: number;
  forward: number;
  sprint: boolean;
  dash: boolean;
};

const DEFAULT_KEYBINDS: Keybinds = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  dash: "Space",
  sprint: "ShiftLeft",
  pause: "Escape",
};

export class InputManager {
  private keyState = new Set<string>();
  private virtualStick = new Vector2();
  private virtualForward = 0;
  private dashQueued = false;
  private sprintTouch = false;
  private keybinds: Keybinds = DEFAULT_KEYBINDS;
  private listenersBound = false;

  connect() {
    if (this.listenersBound) return;
    this.listenersBound = true;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.reset);
  }

  disconnect() {
    if (!this.listenersBound) return;
    this.listenersBound = false;
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.reset);
    this.reset();
  }

  updateKeybinds(keybinds: Keybinds) {
    this.keybinds = keybinds;
  }

  sample(): InputSample {
    const lateral = this.axis(this.keybinds.left, this.keybinds.right) + this.virtualStick.x;
    const vertical = this.axis(this.keybinds.backward, this.keybinds.forward) + this.virtualStick.y;
    const forward = this.virtualForward;
    const sprint = this.keyState.has(this.keybinds.sprint) || this.sprintTouch;
    const dash = this.consumeDash();
    return { lateral, vertical, forward, sprint, dash };
  }

  setVirtualStick(x: number, y: number) {
    this.virtualStick.set(clamp(x, -1, 1), clamp(y, -1, 1));
  }

  setVirtualForward(value: number) {
    this.virtualForward = clamp(value, -1, 1);
  }

  setDashPressed(value: boolean) {
    if (value) {
      this.dashQueued = true;
    }
  }

  setSprintPressed(value: boolean) {
    this.sprintTouch = value;
  }

  consumeDash(): boolean {
    const triggered = this.dashQueued || this.keyState.has(this.keybinds.dash);
    this.dashQueued = false;
    return triggered;
  }

  private onKeyDown = (event: KeyboardEvent) => {
    this.keyState.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keyState.delete(event.code);
  };

  private axis(negativeKey: string, positiveKey: string) {
    let value = 0;
    if (this.keyState.has(positiveKey)) value += 1;
    if (this.keyState.has(negativeKey)) value -= 1;
    return value;
  }

  private reset = () => {
    this.keyState.clear();
    this.virtualStick.set(0, 0);
    this.virtualForward = 0;
    this.dashQueued = false;
    this.sprintTouch = false;
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export const inputManager = new InputManager();
