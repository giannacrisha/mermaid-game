type GameEventType = "restart" | "pause" | "resume";

type GameEventDetailMap = {
  restart: undefined;
  pause: undefined;
  resume: undefined;
};

type GameEventListener<K extends GameEventType> = (detail: GameEventDetailMap[K]) => void;

class GameBridge {
  private target = new EventTarget();
  private listenerMap = new WeakMap<GameEventListener<any>, EventListener>();

  on<K extends GameEventType>(type: K, listener: GameEventListener<K>) {
    const wrapped = ((event: Event) => listener((event as CustomEvent<GameEventDetailMap[K]>).detail)) as EventListener;
    this.listenerMap.set(listener, wrapped);
    this.target.addEventListener(type, wrapped);
  }

  off<K extends GameEventType>(type: K, listener: GameEventListener<K>) {
    const wrapped = this.listenerMap.get(listener);
    if (wrapped) {
      this.target.removeEventListener(type, wrapped);
      this.listenerMap.delete(listener);
    }
  }

  emit<K extends GameEventType>(type: K, detail?: GameEventDetailMap[K]) {
    const event = new CustomEvent(type, { detail });
    this.target.dispatchEvent(event);
  }
}

export const gameBridge = new GameBridge();
