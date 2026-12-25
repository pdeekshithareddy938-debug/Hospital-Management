import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { getStoredToken } from '../services/apiClient';
import { useAuth } from './AuthContext';

const SocketContext = createContext({ connected: false, events: [] });
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5050';

export function SocketProvider({ children }) {
  const { isAuthenticated, sessionMode } = useAuth();
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    const token = getStoredToken();
    if (!isAuthenticated || sessionMode !== 'api' || !token) {
      setConnected(false);
      return undefined;
    }

    const socket = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 3 });
    const pushEvent = (type, payload) => {
      setEvents((prev) => [{ id: `${Date.now()}-${Math.random()}`, type, ...payload }, ...prev].slice(0, 20));
    };

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('appointment:created', (p) => pushEvent('New Appointment', p));
    socket.on('admission:created', (p) => pushEvent('IPD Admission', p));
    socket.on('emergency:alert', (p) => pushEvent('Emergency Alert', p));
    socket.on('emergency:updated', (p) => pushEvent('Emergency Updated', p));
    socket.on('lab:critical_result', (p) => pushEvent('Critical Lab Result', p));
    socket.on('billing:payment_recorded', (p) => pushEvent('Payment Recorded', p));
    socket.on('queue:updated', (p) => pushEvent('Queue Updated', p));
    socket.on('pharmacy:dispensed', (p) => pushEvent('Medicine Dispensed', p));
    socket.on('vitals:abnormal', (p) => pushEvent('Abnormal Vitals Alert', p));
    socket.on('inventory:alert', (p) => pushEvent('Low Inventory Alert', p));

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [isAuthenticated, sessionMode]);

  const value = useMemo(() => ({ connected, events }), [connected, events]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
