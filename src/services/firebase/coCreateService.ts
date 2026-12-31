import { CoCreateCanvasStroke, CoCreateState } from '../../types';

class CoCreateService {
  private readonly STORAGE_PREFIX = 'mindo_cocreate_';
  private stateMap: Map<string, CoCreateState> = new Map();
  private listeners: Map<string, ((state: CoCreateState) => void)[]> = new Map();

  constructor() {
    this.init();
  }

  private init() {
    // Co-create sessions are initialized on demand per conversation
  }

  getCoCreateState(conversationId: string): CoCreateState {
    if (this.stateMap.has(conversationId)) {
      return this.stateMap.get(conversationId)!;
    }

    try {
      const stored = localStorage.getItem(`${this.STORAGE_PREFIX}${conversationId}`);
      if (stored) {
        const parsed = JSON.parse(stored) as CoCreateState;
        this.stateMap.set(conversationId, parsed);
        return parsed;
      }
    } catch {
      // ignore
    }

    const defaultState: CoCreateState = {
      conversationId,
      strokes: [],
      notes: '✨ Shared Mindful Notes\n\n• Dialogue Prompt: What resonated deeply with you this week?\n• Collaborative Reflection:\n',
      lastUpdatedBy: 'System',
      lastUpdatedAt: new Date().toISOString(),
    };

    this.stateMap.set(conversationId, defaultState);
    return defaultState;
  }

  subscribe(conversationId: string, listener: (state: CoCreateState) => void): () => void {
    if (!this.listeners.has(conversationId)) {
      this.listeners.set(conversationId, []);
    }
    this.listeners.get(conversationId)!.push(listener);

    // Initial state trigger
    listener(this.getCoCreateState(conversationId));

    return () => {
      const list = this.listeners.get(conversationId) || [];
      this.listeners.set(
        conversationId,
        list.filter((l) => l !== listener)
      );
    };
  }

  private notify(conversationId: string) {
    const state = this.getCoCreateState(conversationId);
    try {
      localStorage.setItem(`${this.STORAGE_PREFIX}${conversationId}`, JSON.stringify(state));
    } catch {
      // storage full
    }
    const list = this.listeners.get(conversationId) || [];
    list.forEach((l) => l(state));
  }

  addStroke(conversationId: string, stroke: CoCreateCanvasStroke, userName: string) {
    const state = this.getCoCreateState(conversationId);
    state.strokes.push(stroke);
    state.lastUpdatedBy = userName;
    state.lastUpdatedAt = new Date().toISOString();
    this.notify(conversationId);
  }

  undoStroke(conversationId: string, userName: string) {
    const state = this.getCoCreateState(conversationId);
    if (state.strokes.length > 0) {
      state.strokes.pop();
      state.lastUpdatedBy = userName;
      state.lastUpdatedAt = new Date().toISOString();
      this.notify(conversationId);
    }
  }

  clearCanvas(conversationId: string, userName: string) {
    const state = this.getCoCreateState(conversationId);
    state.strokes = [];
    state.lastUpdatedBy = userName;
    state.lastUpdatedAt = new Date().toISOString();
    this.notify(conversationId);
  }

  updateNotes(conversationId: string, notes: string, userName: string) {
    const state = this.getCoCreateState(conversationId);
    state.notes = notes;
    state.lastUpdatedBy = userName;
    state.lastUpdatedAt = new Date().toISOString();
    this.notify(conversationId);
  }
}

export const coCreateService = new CoCreateService();
