import { io } from "socket.io-client";

let socket = null;
let currentUserId = null;
let connectPromise = null;

export function getMyUserId() {
  return currentUserId;
}

function getGameServerUrl() {
  if (process.env.NEXT_PUBLIC_GAME_SERVER_URL) return process.env.NEXT_PUBLIC_GAME_SERVER_URL;
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:4000`;
  }
  return "http://localhost:4000";
}

export async function connectSocket() {
  if (socket && socket.connected && currentUserId) return socket;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    let token = null;
    try {
      let res = await fetch("/api/game/token");
      if (res.status === 401) {
        connectPromise = null;
        throw new Error("Authentication required");
      }
      if (res.ok) {
        const data = await res.json();
        token = data.token;
        currentUserId = data.id;
      }
    } catch {
      return null;
    }

    if (!socket) {
      socket = io(getGameServerUrl(), {
        autoConnect: false,
        auth: token ? { token } : undefined,
      });
    } else if (token && !socket.connected) {
      socket.auth = { token };
    }

    if (!socket.connected) {
      socket.connect();
    }
    return socket;
  })();

  try {
    return await connectPromise;
  } finally {
    connectPromise = null;
  }
}

export default function socketClient() {
  if (!socket) {
    socket = io(getGameServerUrl(), {
      autoConnect: false,
    });
  }
  return socket;
}
