import type { Attachment } from '../story';

export interface DeptStep {
  /** Your email's text, between the greeting and the sign-off. Left out on the first step. */
  you?: string;
  youAttach?: Attachment[];
  /** The reply's text, between "Hi <name>," and the department's sign-off. */
  reply: string;
  replyAttach?: Attachment[];
  /** The reply is exactly `reply`, with no greeting or sign-off (auto-replies, "APPRO ED"). */
  bare?: boolean;
}

export interface DeptThread {
  steps: [DeptStep, DeptStep, DeptStep, DeptStep];
}

export const file = (name: string, size: string): Attachment => ({ name, size });
