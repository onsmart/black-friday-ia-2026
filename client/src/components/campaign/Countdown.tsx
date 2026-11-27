import { useEffect, useState } from "react";
import { CAMPAIGN } from "@shared/campaign";

const START = new Date(CAMPAIGN.startsAt).getTime();
const END = new Date(CAMPAIGN.endsAt).getTime();

type CountdownPhase = "before" | "live" | "ended";

type CountdownState = {
  phase: CountdownPhase;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

const emptyCountdown: CountdownState = {
  phase: "before",
  days: 0,
  hours: 0,
  minutes: 0,
  seconds: 0,
};

function getCountdown(now: number): CountdownState {
  if (now >= END) return { ...emptyCountdown, phase: "ended" };

  const phase: CountdownPhase = now >= START ? "live" : "before";
  const distance = Math.max((phase === "live" ? END : START) - now, 0);
  const totalSeconds = Math.floor(distance / 1000);

  return {
    phase,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function pad(value: number | null) {
  if (value === null) return "--";
  return String(value).padStart(2, "0");
}

export function Countdown() {
  const [countdown, setCountdown] = useState<CountdownState | null>(null);

  useEffect(() => {
    const update = () => setCountdown(getCountdown(Date.now()));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const phase = countdown?.phase ?? "before";
  const label =
    phase === "live"
      ? "A campanha está em andamento"
      : phase === "ended"
        ? "Campanha encerrada"
        : "Abertura em";
  const helper =
    phase === "live"
      ? "tempo restante até 30/11, às 17h de Brasília"
      : phase === "ended"
        ? "Acompanhe os próximos movimentos da Onsmart.AI"
        : "27 de novembro de 2026 • 08h de Brasília";

  return (
    <aside
      className="campaign-countdown"
      aria-label="Contagem regressiva da Black Friday da IA"
    >
      <div className="campaign-countdown__topline">
        <span
          className={`campaign-status campaign-status--${phase}`}
          aria-hidden="true"
        />
        <span>{label}</span>
      </div>
      <div className="campaign-countdown__grid" aria-live="polite">
        {[
          [countdown ? countdown.days : null, "dias"],
          [countdown ? countdown.hours : null, "horas"],
          [countdown ? countdown.minutes : null, "min"],
          [countdown ? countdown.seconds : null, "seg"],
        ].map(([value, unit]) => (
          <div className="campaign-countdown__cell" key={unit}>
            <strong>{pad(value as number | null)}</strong>
            <span>{unit}</span>
          </div>
        ))}
      </div>
      <p>{helper}</p>
    </aside>
  );
}
