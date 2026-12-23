/** The game's difficulties. Each one up raises every wave by 1 on the 1-7 scale (stage/waves.ts), from the first. */
export const MODE_IDS = ['office', 'overtime', 'burnout'] as const;
export type ModeId = (typeof MODE_IDS)[number];

export interface Mode {
  name: string;
  blurb: string;
  /** Added to the difficulty of every wave. */
  harder: number;
}

export const MODES: Record<ModeId, Mode> = {
  office: { name: 'Office Hours', blurb: 'Nine to six. Start here.', harder: 0 },
  overtime: { name: 'Overtime', blurb: 'Just one more thing before you go. Harder waves from the start.', harder: 1 },
  burnout: { name: 'Burnout', blurb: 'Replying at 2 a.m. The hardest waves, and enemies you meet nowhere else.', harder: 2 },
};

export const isMode = (id: unknown): id is ModeId => MODE_IDS.includes(id as ModeId);
