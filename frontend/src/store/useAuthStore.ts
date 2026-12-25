import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { User } from '../types';
import { smartApi } from '../services/api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5055';

interface AuthState {
  user: User | null;
  token: string | null;
  syncTick: number;
  socketConnected: boolean;
  socket: Socket | null;
  setSession: (token: string, refreshToken: string, user: User) => void;
  initSession: () => Promise<void>;
  logout: () => Promise<void>;
  bumpSync: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('micro360_v2_token'),
  syncTick: 0,
  socketConnected: false,
  socket: null,

  bumpSync: () => set((s) => ({ syncTick: s.syncTick + 1 })),

  setSession: (token, refreshToken, user) => {
    localStorage.setItem('micro360_v2_token', token);
    localStorage.setItem('micro360_v2_refresh', refreshToken);
    get().socket?.disconnect();
    const sock = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 4 });
    sock.on('connect', () => set({ socketConnected: true }));
    sock.on('disconnect', () => set({ socketConnected: false }));
    sock.on('data:sync', () => get().bumpSync());
    sock.on('queue:updated', () => get().bumpSync());
    sock.on('appointment:created', () => get().bumpSync());
    sock.on('emergency:alert', () => get().bumpSync());
    set({ token, user, socket: sock });
  },

  initSession: async () => {
    const token = localStorage.getItem('micro360_v2_token');
    if (!token) return;
    try {
      const res = await smartApi.me();
      const sock = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 4 });
      sock.on('connect', () => set({ socketConnected: true }));
      sock.on('disconnect', () => set({ socketConnected: false }));
      sock.on('data:sync', () => get().bumpSync());
      sock.on('queue:updated', () => get().bumpSync());
      sock.on('appointment:created', () => get().bumpSync());
      set({ user: res.user, token, socket: sock });
    } catch {
      localStorage.removeItem('micro360_v2_token');
      localStorage.removeItem('micro360_v2_refresh');
      set({ user: null, token: null });
    }
  },

  logout: async () => {
    const rf = localStorage.getItem('micro360_v2_refresh');
    await smartApi.logout(rf);
    localStorage.removeItem('micro360_v2_token');
    localStorage.removeItem('micro360_v2_refresh');
    get().socket?.disconnect();
    set({ user: null, token: null, socket: null, socketConnected: false });
  },
}));
