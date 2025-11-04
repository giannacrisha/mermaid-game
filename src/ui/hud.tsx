import { useMemo } from "react";
import { useGameStore } from "@/state/gameStore";

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const HUD = () => {
  const { score, pearls, multiplier, oxygen, oxygenMax, lives, stamina, staminaMax, streak, bestStreak, progress, paused, inResults } =
    useGameStore((state) => ({
      score: Math.round(state.score),
      pearls: state.pearls,
      multiplier: state.multiplier,
      oxygen: state.oxygen,
      oxygenMax: state.oxygenMax,
      lives: state.lives,
      stamina: state.stamina,
      staminaMax: state.staminaMax,
      streak: state.streak,
      bestStreak: state.bestStreak,
      progress: state.progress,
      paused: state.paused,
      inResults: state.inResults,
    }));

  const oxygenPercent = clamp01(oxygen / oxygenMax);
  const staminaPercent = clamp01(stamina / staminaMax);
  const progressPercent = clamp01(progress);

  const livesArray = useMemo(() => Array.from({ length: 3 }, (_, i) => i < lives), [lives]);

  return (
    <div className="hud" aria-hidden={paused && !inResults}>
      <div className="hud-top">
        <div className="hud-card">
          <p className="hud-label">Score</p>
          <p className="hud-value">{score.toLocaleString()}</p>
          <p className="hud-sub">Pearls {pearls}</p>
        </div>
        <div className="hud-card">
          <p className="hud-label">Flow</p>
          <p className="hud-value">x{multiplier.toFixed(1)}</p>
          <p className="hud-sub">Streak {streak} · Best {bestStreak}</p>
        </div>
      </div>

      <div className="hud-top-right">
        <div className="hud-bar-label">Oxygen</div>
        <div className="hud-bar">
          <div className="hud-bar-fill" style={{ width: `${oxygenPercent * 100}%` }} />
        </div>
        <div className="hud-lives" aria-label={`Lives remaining ${lives}`}>
          {livesArray.map((filled, index) => (
            <span key={index} className={`hud-life ${filled ? "is-filled" : "is-empty"}`} />
          ))}
        </div>
      </div>

      <div className="hud-bottom">
        <div className="hud-bar-label">Stamina</div>
        <div className="hud-bar hud-bar--stamina">
          <div className="hud-bar-fill" style={{ width: `${staminaPercent * 100}%` }} />
        </div>
        <div className="hud-progress" role="progressbar" aria-valuenow={Math.round(progressPercent * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="hud-progress-line">
            <div className="hud-progress-fill" style={{ width: `${progressPercent * 100}%` }} />
          </div>
          <span className="hud-progress-caption">Route to buoy</span>
        </div>
      </div>
    </div>
  );
};

export default HUD;
