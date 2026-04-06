import { v4 as uuidv4 } from "uuid";

/**
 * Simple in-memory store for stories.
 * Entries expire after 1 hour to avoid memory bloat.
 */
class StoryStore {
  constructor() {
    this.store = new Map();
    this.TTL_MS = 60 * 60 * 1000; // 1 hour

    // Clean up expired entries every 15 minutes
    setInterval(() => this.cleanup(), 15 * 60 * 1000);
  }

  save(data) {
    const id = uuidv4();
    const entry = {
      id,
      ...data,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + this.TTL_MS,
    };
    this.store.set(id, entry);
    return entry;
  }

  get(id) {
    const entry = this.store.get(id);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(id);
      return null;
    }
    return entry;
  }

  update(id, updates) {
    const entry = this.get(id);
    if (!entry) return null;
    const updated = { ...entry, ...updates };
    this.store.set(id, updated);
    return updated;
  }

  list() {
    this.cleanup();
    return Array.from(this.store.values()).map(({ pdfBuffer, imageBase64, ...rest }) => rest);
  }

  cleanup() {
    const now = Date.now();
    for (const [id, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(id);
      }
    }
  }
}

export const storyStore = new StoryStore();
