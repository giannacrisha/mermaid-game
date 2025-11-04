import { gameBridge } from "@/three/uiBridge";
import { useGameStore } from "@/state/gameStore";

type PauseMenuProps = {
  visible: boolean;
};

const PauseMenu = ({ visible }: PauseMenuProps) => {
  const settings = useGameStore((state) => state.settings);

  if (!visible) return null;

  return (
    <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="pause-card">
        <h2 id="pause-title">Flow with the current. Avoid the reefs. Collect memory pearls.</h2>
        <p className="pause-sub">Graphics: {settings.graphics.toUpperCase()} · FXAA {settings.fxaa ? "On" : "Off"} · Bloom {settings.bloom ? "On" : "Off"}</p>
        <div className="pause-actions">
          <button type="button" onClick={() => gameBridge.emit("resume")}>Resume</button>
          <button type="button" onClick={() => gameBridge.emit("restart")}>Restart</button>
          <button type="button" className="ghost">Settings</button>
          <button type="button" className="ghost">Controls</button>
        </div>
      </div>
    </div>
  );
};

export default PauseMenu;
