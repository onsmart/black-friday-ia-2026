export const LEAD_CHALLENGES = [
  "equipe",
  "lideranca",
  "processos",
  "integrado",
  "nao-sei",
] as const;

export type LeadChallenge = (typeof LEAD_CHALLENGES)[number];
