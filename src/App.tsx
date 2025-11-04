import { useEffect } from "react";
import GameCanvas from "./three/GameCanvas";
import HUD from "./ui/hud";
import PauseMenu from "./ui/pauseMenu";
import ResultsModal from "./ui/resultsModal";
import MobileControls from "./ui/mobileControls";
import { useGameStore, useGameActions } from "./state/gameStore";

const App = () => {
  const paused = useGameStore((state) => state.paused);
  const inResults = useGameStore((state) => state.inResults);
  const actions = useGameActions();

  useEffect(() => {
    if (inResults) {
      actions.setPaused(true);
    }
  }, [actions, inResults]);

  return (
    <div className="app-shell">
      <GameCanvas />
      <HUD />
      <PauseMenu visible={paused && !inResults} />
      <ResultsModal />
      <MobileControls />
    </div>
  );
};

export default App;
