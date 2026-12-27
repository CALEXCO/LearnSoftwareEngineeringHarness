export type Status = 'pending' | 'in-progress' | 'completed';

/** Where the statuses are saved. The interface decides the place. */
export interface StatusStore {
  read(id: string): Status | undefined;
  save(id: string, status: Status): void;
}

export class Progress {
  constructor(private readonly store: StatusStore) {}

  status(id: string): Status {
    return this.store.read(id) ?? 'pending';
  }

  /** The student has touched the exercise: red → yellow. Returns whether it changed. */
  async start(id: string): Promise<boolean> {
    if (this.status(id) !== 'pending') { return false; }
    await this.set(id, 'in-progress');
    return true;
  }

  /** Sets the status unconditionally. The green is up to the teacher, never the student. */
  async set(id: string, status: Status): Promise<void> {
    this.store.save(id, status);
  }
}
