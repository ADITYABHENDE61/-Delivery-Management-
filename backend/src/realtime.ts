import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

let io: Server | undefined;
type SocketClaims = { sub: string; role: 'ADMIN' | 'RIDER'; riderId: string | null };

export function attachRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: process.env.FRONTEND_ORIGIN?.split(',') ?? 'http://localhost:5173' } });
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const claims = jwt.verify(token, process.env.JWT_SECRET!) as SocketClaims;
      if (!claims.sub || !['ADMIN', 'RIDER'].includes(claims.role) || (claims.role === 'RIDER' && !claims.riderId)) return next(new Error('Invalid token claims'));
      socket.data.userId = claims.sub;
      socket.data.role = claims.role;
      socket.data.riderId = claims.riderId;
      return next();
    }
    catch { return next(new Error('Invalid or expired token')); }
  });
  io.on('connection', (socket) => {
    if (socket.data.role === 'ADMIN') socket.join('operations');
    if (socket.data.role === 'RIDER' && socket.data.riderId) socket.join(`rider:${socket.data.riderId}`);
    socket.emit('connection:ready', { connected: true });
  });
  return io;
}
export function publish(event: string, payload: unknown) {
  const riderId = (payload as { rider_id?: string | null } | null)?.rider_id;
  io?.to('operations').emit(event, payload);
  if (riderId) io?.to(`rider:${riderId}`).emit(event, payload);
}
