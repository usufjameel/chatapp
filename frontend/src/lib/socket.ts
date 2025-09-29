import { io } from 'socket.io-client';

const socket = io(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001', {
  autoConnect: false,
  reconnection: true,
  timeout: 5000,
});

export default socket;