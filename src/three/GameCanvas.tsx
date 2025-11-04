import { useEffect, useRef } from "react";
import { createGameScene } from "./scene";
import type { GameSceneController } from "./scene";
import { useGameStore } from "../state/gameStore";

const GameCanvas = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<GameSceneController | null>(null);
  const paused = useGameStore((state) => state.paused);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const controller = createGameScene(container);
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  return <div ref={containerRef} className="game-canvas" />;
};

export default GameCanvas;
