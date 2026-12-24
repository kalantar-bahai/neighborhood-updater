import type { Activity } from '@/types';

type ActivityRows = Record<'ccs' | 'jygs' | 'scs' | 'devotionals', Activity>;
type ActivityType = keyof ActivityRows;
type ActivityField = 'act' | 'part' | 'fof';

export function activityKey(type: ActivityType, field: ActivityField): string {
  return `activities.${type}.${field}`;
}

const TYPES = ['ccs', 'jygs', 'scs', 'devotionals'] as const;
const FIELDS = ['act', 'part', 'fof'] as const;
const CELLS = TYPES.flatMap(type => FIELDS.map(field => ({ type, field, key: activityKey(type, field) })));

// Lays the server's activity numbers over the form, leaving held cells as they are on screen.
// isOverridden and offSrp (#563, #568) are the server's own flags, so they always come across.
function mergeActivities(current: ActivityRows, server: ActivityRows, held: (key: string) => boolean): ActivityRows {
  const merged = { ...current };
  for (const type of TYPES) merged[type] = { ...current[type], isOverridden: server[type].isOverridden, offSrp: server[type].offSrp };
  for (const { type, field, key } of CELLS) {
    if (!held(key)) merged[type][field] = server[type][field];
  }
  return merged;
}

// Bookkeeping for DetailView's autosave: one queue per field, failures kept per field, and which cells a
// save's reply may overwrite. It knows nothing about the payloads; each job brings its own send().

export interface SaveView {
  msg: string;
  type: 'idle' | 'success' | 'error';
  canRetry: boolean;
}

export interface SaveJob<T = unknown> {
  // The field. Failures and the last value sent are tracked under it.
  key: string;
  // Saves in one lane run one at a time, in order. Defaults to the field itself.
  lane?: string;
  label: string;
  value: unknown;
  send: () => Promise<T>; // throws when the save fails
  // false: the page reverts the field on failure, so there is nothing to retry.
  retryable?: boolean;
  // stamp: when this request was sent, for held().
  onSuccess?: (result: T, info: { stamp: number }) => void;
  // latest: no newer value of this field is waiting. confirmed: the last value saved, if any.
  onError?: (info: { latest: boolean; confirmed: unknown }) => void;
  // Runs once the field's newest value has been saved.
  reload?: () => void;
}

export class SaveQueue {
  private seq = 0;
  private total = 0;
  private lanes = new Map<string, Promise<void>>();
  private pending = new Map<string, number>();
  private sent = new Map<string, unknown>();
  private confirmed = new Map<string, unknown>();
  private failures = new Map<string, { job: SaveJob; msg: string; order: number }>();
  private reloads = new Map<string, () => void>();
  private editedAt = new Map<string, number>();
  private submittedAt = new Map<string, number>();

  constructor(private onChange: (view: SaveView) => void) {}

  saving(): boolean { return this.total > 0; }

  // The last value sent for a field; `initial` is what the page loaded with.
  latest<V>(key: string, initial: V): V {
    return this.sent.has(key) ? this.sent.get(key) as V : initial;
  }

  // Compared with the last value sent, not the last saved. After a failure the server's value is
  // unknown, so anything is worth sending.
  needsSend(key: string, value: unknown, initial: unknown): boolean {
    if (!this.pending.get(key) && this.failures.has(key)) return true;
    return value !== this.latest(key, initial);
  }

  // The user typed in a field.
  edited(key: string): void { this.editedAt.set(key, ++this.seq); }

  // The user left a field as it was last sent.
  unchanged(key: string): void { this.editedAt.delete(key); }

  // The page took a server value for a field without sending it.
  accept(key: string, value: unknown): void {
    this.sent.set(key, value);
    this.confirmed.set(key, value);
  }

  // True when a reply to a request sent at `stamp` must not overwrite the field: typed in since,
  // typed in and not sent, still waiting to be saved, or failed.
  held(key: string, stamp: number): boolean {
    const edit = this.editedAt.get(key) ?? 0;
    return edit > stamp || edit > (this.submittedAt.get(key) ?? 0) || !!this.pending.get(key) || this.failures.has(key);
  }

  // Takes a save's activity reply: decides now which cells it may overwrite, records those as the last
  // value sent, and returns the update to apply to the form.
  takeActivities(server: ActivityRows, stamp: number): (current: ActivityRows) => ActivityRows {
    const kept = new Set<string>();
    for (const { type, field, key } of CELLS) {
      if (this.held(key, stamp)) kept.add(key);
      else this.accept(key, server[type][field]);
    }
    return current => mergeActivities(current, server, key => kept.has(key));
  }

  submit<T>(job: SaveJob<T>): void {
    this.submittedAt.set(job.key, ++this.seq);
    this.enqueue(job as SaveJob);
    this.emit();
  }

  // Resends every failed field that is not already on its way.
  retry(): void {
    // enqueue, not submit: anything typed since the failed send stays unsent.
    for (const { job } of this.retryable()) this.enqueue(job);
    this.emit();
  }

  private retryable() {
    return [...this.failures.values()].filter(f => !this.pending.get(f.job.key)).sort((a, b) => a.order - b.order);
  }

  private enqueue(job: SaveJob): void {
    const lane = job.lane ?? job.key;
    this.sent.set(job.key, job.value);
    this.pending.set(job.key, (this.pending.get(job.key) ?? 0) + 1);
    this.total++;
    const next = (this.lanes.get(lane) ?? Promise.resolve()).then(() => this.run(job));
    // A callback that throws must not stall the lane.
    this.lanes.set(lane, next.catch(e => console.error(e)));
  }

  private async run(job: SaveJob): Promise<void> {
    const stamp = ++this.seq;
    let result: unknown;
    try {
      result = await job.send();
    } catch (e: unknown) {
      this.fail(job, e instanceof Error ? e.message : String(e));
      return;
    }
    const left = this.finish(job.key);
    this.confirmed.set(job.key, job.value);
    this.failures.delete(job.key);
    if (job.reload) this.reloads.set(job.key, job.reload);
    job.onSuccess?.(result, { stamp });
    this.emit();
    const reload = left === 0 ? this.reloads.get(job.key) : undefined;
    if (reload) {
      this.reloads.delete(job.key);
      reload();
    }
  }

  private finish(key: string): number {
    const left = (this.pending.get(key) ?? 1) - 1;
    this.pending.set(key, left);
    this.total--;
    return left;
  }

  private fail(job: SaveJob, message: string): void {
    const latest = this.finish(job.key) === 0;
    const msg = `Failed to save ${job.label}: ${message}`;
    const retryable = job.retryable !== false;
    // A failure with a newer value waiting is overtaken: that save decides how the field ends up.
    if (latest) {
      if (retryable) {
        this.failures.set(job.key, { job, msg, order: ++this.seq });
      } else {
        this.failures.delete(job.key);
        if (this.confirmed.has(job.key)) this.sent.set(job.key, this.confirmed.get(job.key));
        else this.sent.delete(job.key);
      }
    }
    job.onError?.({ latest, confirmed: this.confirmed.get(job.key) });
    this.emit(retryable ? undefined : msg);
  }

  // A failure stays on show, with Retry, until its own field is saved.
  private emit(refused?: string): void {
    const failed = this.retryable();
    const canRetry = failed.length > 0;
    const error = refused ?? failed[failed.length - 1]?.msg;
    if (error) this.onChange({ msg: error, type: 'error', canRetry });
    else if (this.saving()) this.onChange({ msg: 'Saving…', type: 'idle', canRetry });
    else this.onChange({ msg: 'Saved', type: 'success', canRetry });
  }
}
