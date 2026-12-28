import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL, tokens } from './api';

let socket: Socket | null = null;

/** One shared Socket.IO connection per signed-in session; the token is re-read on every (re)connect. */
export function connectRealtime(): Socket {
  socket ??= io(API_BASE_URL, {
    auth: (send) => send({ token: tokens.access }),
    transports: ['websocket', 'polling'],
  });
  return socket;
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
}
