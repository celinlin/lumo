/**
 * Application lifecycle — deterministic state machine (no AI involved).
 * Every transition is validated server-side and written to application_events.
 */
export const APP_STATUSES = [
  'discovered',
  'saved',
  'preparing',
  'pending_review',
  'authorized',
  'sending',
  'sent_confirmed',
  'sent_declared', // user says they submitted it themselves (assisted channel) — never shown as "confirmed"
  'action_required',
  'awaiting_response',
  'interview',
  'assessment',
  'rejected',
  'offer',
  'closed',
] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export const TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  discovered: ['saved', 'preparing', 'closed'],
  saved: ['preparing', 'closed'],
  preparing: ['pending_review', 'action_required', 'closed'],
  pending_review: ['authorized', 'preparing', 'closed', 'sent_declared', 'action_required'],
  authorized: ['sending', 'pending_review', 'closed', 'action_required'],
  sending: ['sent_confirmed', 'action_required', 'authorized'],
  action_required: ['preparing', 'pending_review', 'authorized', 'sending', 'sent_declared', 'closed'],
  sent_confirmed: ['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'],
  sent_declared: ['awaiting_response', 'interview', 'assessment', 'rejected', 'offer', 'closed'],
  awaiting_response: ['interview', 'assessment', 'rejected', 'offer', 'closed'],
  interview: ['assessment', 'interview', 'rejected', 'offer', 'closed'],
  assessment: ['interview', 'rejected', 'offer', 'closed'],
  rejected: ['closed'],
  offer: ['closed'],
  closed: [],
};

export function canTransition(from: AppStatus, to: AppStatus) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/** Groups used by Kanban / tracker */
export const STATUS_GROUP: Record<AppStatus, 'prep' | 'review' | 'sending' | 'sent' | 'process' | 'done' | 'blocked'> = {
  discovered: 'prep',
  saved: 'prep',
  preparing: 'prep',
  pending_review: 'review',
  authorized: 'sending',
  sending: 'sending',
  action_required: 'blocked',
  sent_confirmed: 'sent',
  sent_declared: 'sent',
  awaiting_response: 'sent',
  interview: 'process',
  assessment: 'process',
  rejected: 'done',
  offer: 'done',
  closed: 'done',
};
