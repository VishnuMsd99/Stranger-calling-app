import { CallType, Gender } from '../types';

export interface QueueEntry {
  userId: string;
  gender: Gender;
  language: string;
  mood: string;
  callType: CallType;
  preferredGender: 'ANY' | 'FEMALE' | 'MALE';
  joinedAt: number;
}

class MatchmakingQueue {
  private entries = new Map<string, QueueEntry>();

  join(entry: QueueEntry): void {
    this.entries.set(entry.userId, entry);
  }

  leave(userId: string): void {
    this.entries.delete(userId);
  }

  size(): number {
    return this.entries.size;
  }

  findMatch(seeker: QueueEntry, blockedIds: Set<string>): QueueEntry | null {
    for (const candidate of this.entries.values()) {
      if (candidate.userId === seeker.userId) continue;
      if (blockedIds.has(candidate.userId)) continue;
      if (candidate.callType !== seeker.callType) continue;
      if (candidate.language !== seeker.language) continue;
      if (seeker.preferredGender !== 'ANY' && candidate.gender !== seeker.preferredGender) continue;
      if (candidate.preferredGender !== 'ANY' && seeker.gender !== candidate.preferredGender) continue;
      return candidate;
    }
    return null;
  }

  listAll(): QueueEntry[] {
    return Array.from(this.entries.values());
  }
}

export const matchmakingQueue = new MatchmakingQueue();
