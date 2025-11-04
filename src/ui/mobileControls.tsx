import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { inputManager } from "@/three/input";

const MobileControls = () => {
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const origin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const isTouch = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
    if (isTouch) setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) {
      inputManager.setVirtualStick(0, 0);
      inputManager.setDashPressed(false);
      inputManager.setSprintPressed(false);
    }
  }, [enabled]);

  if (!enabled) return null;

  const onStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setActive(true);
    origin.current = { x: event.clientX, y: event.clientY };
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!active) return;
    const dx = event.clientX - origin.current.x;
    const dy = event.clientY - origin.current.y;
    const radius = 60;
    const clampedX = clamp(dx / radius, -1, 1);
    const clampedY = clamp(dy / radius, -1, 1);
    inputManager.setVirtualStick(clampedX, -clampedY);
    if (handleRef.current) {
      handleRef.current.style.transform = `translate(${clampedX * 32}px, ${clampedY * 32}px)`;
    }
  };

  const onEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    setActive(false);
    inputManager.setVirtualStick(0, 0);
    if (handleRef.current) {
      handleRef.current.style.transform = "translate(0, 0)";
    }
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);
  };

  return (
    <div className="mobile-controls">
      <div className="mobile-joystick" ref={joystickRef} onPointerDown={onStart} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
        <div className="mobile-joystick-handle" ref={handleRef} />
      </div>
      <div className="mobile-buttons">
        <button
          type="button"
          className="mobile-button"
          onPointerDown={() => inputManager.setSprintPressed(true)}
          onPointerUp={() => inputManager.setSprintPressed(false)}
          onPointerCancel={() => inputManager.setSprintPressed(false)}
        >
          Sprint
        </button>
        <button
          type="button"
          className="mobile-button"
          onPointerDown={() => inputManager.setDashPressed(true)}
          onPointerUp={() => inputManager.setDashPressed(false)}
          onPointerCancel={() => inputManager.setDashPressed(false)}
        >
          Dash
        </button>
      </div>
    </div>
  );
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default MobileControls;
