import { io } from 'socket.io-client';

function getSocketOrigin() {
  const configured = import.meta.env?.VITE_SOCKET_URL;
  if (configured && typeof configured === 'string' && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return undefined;
}

export function createAxoraSocket(accessToken) {
  return io(getSocketOrigin(), {
    autoConnect: false,
    withCredentials: true,
    auth: {
      token: accessToken,
    },
  });
}
