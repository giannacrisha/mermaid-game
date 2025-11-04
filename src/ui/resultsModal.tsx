import { Fragment } from "react";
import { useGameStore, useGameActions } from "@/state/gameStore";
import { gameBridge } from "@/three/uiBridge";

const ResultsModal = () => {
  const runSummary = useGameStore((state) => state.runSummary);
  const inResults = useGameStore((state) => state.inResults);
  const actions = useGameActions();

  if (!inResults || !runSummary) return null;

  const handleRetry = () => {
    actions.setPaused(false);
    gameBridge.emit("restart");
  };

  const handleContinue = () => {
    actions.setPaused(false);
    gameBridge.emit("restart");
  };

  return (
    <div className="results-overlay" role="dialog" aria-modal="true" aria-labelledby="results-title">
      <div className="results-card">
        <h2 id="results-title">Surface reached. Your story glows brighter.</h2>
        <div className="results-grade" aria-label={`Grade ${runSummary.grade}`}>
          <span>{runSummary.grade}</span>
        </div>
        <div className="results-grid">
          <Stat label="Time" value={`${runSummary.time.toFixed(1)} s`} />
          <Stat label="Pearls" value={runSummary.pearls.toString()} />
          <Stat label="Best streak" value={runSummary.bestStreak.toString()} />
          <Stat label="Hits" value={runSummary.hits.toString()} />
        </div>
        <div className="results-actions">
          <button type="button" onClick={handleRetry}>Retry</button>
          <button type="button" className="ghost" onClick={handleContinue}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};

type StatProps = {
  label: string;
  value: string;
};

const Stat = ({ label, value }: StatProps) => (
  <Fragment>
    <span className="results-label">{label}</span>
    <span className="results-value">{value}</span>
  </Fragment>
);

export default ResultsModal;
