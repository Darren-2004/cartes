import http from "node:http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { acceptAttack, announceLastCard, catchMissedAnnouncement, drawCard, getPlayableCards, passTurn, playCards } from "@check/game-engine";
import { createMatch, onRoundEnd, startNextRound } from "@check/game-engine/match";
import { PrismaClient } from "@prisma/client";
import { ACHIEVEMENT_DEFINITIONS, evaluateAchievements } from "./achievements.js";

const PORT = Number(process.env.PORT || 4000);
const SECRET = process.env.GAME_SERVER_JWT_SECRET || process.env.NEXTAUTH_SECRET || "development-only-secret-change-me";
const CORS_ORIGIN = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim()) : null;
const rooms = new Map();
const timers = new Map();
const prisma = process.env.DATABASE_URL ? new PrismaClient() : null;
// "spectator:join" is triggered server-side for eliminated players.

async function persistRound(room, state, res) {
  if (!prisma) return;
  const roundWinnerIndex = state.finishOrder?.[0];
  const roundWinnerId = roundWinnerIndex >= 0 ? state.players?.[roundWinnerIndex]?.id : null;
  for (let i = 0; i < room.players.length; i += 1) {
    const player = room.players[i];
    const stateIndex = state.players?.findIndex((p) => p.id === player.id) ?? -1;
    if (stateIndex < 0) continue;
    const stats = state.playerStats?.[stateIndex] || { cardsPlayed: 0, cardsDrawn: 0, bestCombo: 0 };
    const wonRound = state.players[stateIndex]?.id === roundWinnerId;
    const wonMatch = res.matchOver && room.match?.matchWinnerId === player.id;
    const points = (wonRound ? 10 : 0) + (wonMatch ? 100 : 0);
    const opponents = room.players.filter((p) => p.id !== player.id).map((p) => p.name).join(", ");
    try {
      await prisma.userStats.upsert({
        where: { userId: player.id },
        update: {
          roundsPlayed: { increment: 1 },
          roundsWon: { increment: wonRound ? 1 : 0 },
          matchesPlayed: { increment: res.matchOver ? 1 : 0 },
          matchesWon: { increment: wonMatch ? 1 : 0 },
          cardsPlayed: { increment: stats.cardsPlayed },
          cardsDrawn: { increment: stats.cardsDrawn },
          bestCombo: Math.max(0, stats.bestCombo),
          points: { increment: points },
        },
        create: { userId: player.id, roundsPlayed: 1, roundsWon: wonRound ? 1 : 0, matchesPlayed: res.matchOver ? 1 : 0, matchesWon: wonMatch ? 1 : 0, cardsPlayed: stats.cardsPlayed, cardsDrawn: stats.cardsDrawn, bestCombo: stats.bestCombo, points },
      });
      await prisma.gameHistoryEntry.create({
        data: { userId: player.id, roomCode: room.code, won: Boolean(wonMatch || wonRound), cardsPlayed: stats.cardsPlayed, cardsDrawn: stats.cardsDrawn, bestCombo: stats.bestCombo, opponentNames: opponents },
      });
      for (const code of evaluateAchievements(state, stateIndex)) {
        const definition = ACHIEVEMENT_DEFINITIONS.find((d) => d.code === code);
        await prisma.achievement.upsert({
          where: { code },
          update: {},
          create: { code, label: definition?.label || code, description: definition?.description || code },
        });
        await prisma.userAchievement.upsert({
          where: { userId_achievementCode: { userId: player.id, achievementCode: code } },
          update: {},
          create: { userId: player.id, achievementCode: code },
        });
      }
    } catch (error) {
      console.error("Failed to persist round", player.id, error?.message || error);
    }
  }
}

function roomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? roomCode() : code;
}

function publicRoom(room) {
  return { code: room.code, visibility: room.visibility, hostId: room.hostId, settings: room.settings, players: room.players.map(p => ({ id:p.id,name:p.name,avatar:p.avatar,connected:p.connected,seat:p.seat,spectating:p.spectating || false })) };
}

function playerIndex(room, userId) { return room.players.findIndex(p => p.id === userId); }
function spectating(room, index) { return room.players[index]?.spectating === true; }

function playerView(room, index) {
  const state = room.currentRound;
  const viewerId = room.players[index]?.id;
  const isViewerSpectating = spectating(room, index);
  const safeState = state ? { ...state, matchRef: undefined, lastCardAnnounced: Array.from(state.lastCardAnnounced || []) } : null;
  const base = safeState ? {
    game: {
      ...safeState,
      hands: safeState.hands.map((hand, i) =>
        safeState.players[i]?.id === viewerId ? (isViewerSpectating ? [] : hand) : hand.length
      ),
      stockCount: safeState.stock.length,
      referenceCard: safeState.referenceCard,
      moves: safeState.moves,
      history: safeState.history
    },
    room: publicRoom(room),
    turnDeadline: room.turnDeadline || null
  } : { room: publicRoom(room), turnDeadline: null };
  if (!room.match) return base;
  return {
    ...base,
    match: { cumulativeScores: room.match.cumulativeScores, eliminated: room.match.eliminated, roundsPlayed: room.match.rounds.length, bestOf: room.match.bestOf },
    lastCardAnnounced: Array.from(state?.lastCardAnnounced || []),
    spectating: isViewerSpectating
  };
}

function emitRoom(io, room) { for (const p of room.players) if (p.socketId) io.sockets.sockets.get(p.socketId)?.emit("room-state", publicRoom(room)); }
function emitGame(io, room) {
  room.players.forEach((p,i) => { if (p.socketId) io.sockets.sockets.get(p.socketId)?.emit("game-state", playerView(room,i)); });
}

function clearTimer(room) {
  clearTimeout(timers.get(room.code));
  timers.delete(room.code);
  if (room) room.turnDeadline = null;
}
function handleMaybeRoundEnd(io, room) {
  const state = room.currentRound;
  if (!state?.gameOver || !room.match) return;
  clearTimer(room);
  room.replayHistory = [...state.history];
  const res = onRoundEnd(room.match, state);
  for (const p of room.players) {
    if (room.match.eliminated.includes(p.id) && !p.spectating) {
      p.spectating = true;
      if (p.socketId) io.sockets.sockets.get(p.socketId)?.emit("spectator:join", { playerId: p.id });
    }
  }
  io.to(room.code).emit("game:roundEnd", {
    matchOver: res.matchOver,
    matchWinnerId: room.match.matchWinnerId,
    cumulativeScores: room.match.cumulativeScores,
    eliminated: room.match.eliminated,
  });
  void persistRound(room, state, res);
}

function scheduleTimer(io, room) {
  clearTimer(room);
  const seconds = room.settings.turnTimerSeconds;
  if (!seconds || !room.currentRound || room.currentRound.gameOver) return;
  room.turnDeadline = Date.now() + seconds * 1000;
  timers.set(room.code, setTimeout(() => {
    const state = room.currentRound;
    if (!state || state.gameOver) return;
    const i = state.currentIndex;
    if (state.pendingAttack) acceptAttack(state, i);
    else passTurn(state, i);
    handleMaybeRoundEnd(io, room);
    emitGame(io, room);
    if (!state.gameOver) scheduleTimer(io, room);
  }, seconds * 1000));
}

const httpServer = http.createServer((req,res) => {
  const allowOrigin = CORS_ORIGIN ? CORS_ORIGIN[0] : (req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  if (req.url === "/health") { res.writeHead(200,{"Content-Type":"application/json"}); return res.end(JSON.stringify({ok:true,rooms:rooms.size})); }
  const match = req.url?.match(/^\/rooms\/([A-Z0-9]{4,6})$/);
  if (match) { res.writeHead(200,{"Content-Type":"application/json"}); return res.end(JSON.stringify({exists:rooms.has(match[1])})); }
  res.writeHead(404); res.end();
});

const io = new Server(httpServer,{cors:{origin:CORS_ORIGIN || true,credentials:true}});
io.use((socket,next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.replace(/^Bearer\s+/i,"");
  if (!token) return next(new Error("Authentication required"));
  try { socket.data.user = jwt.verify(token,SECRET); next(); } catch { next(new Error("Invalid session")); }
});

io.on("connection",socket => {
  const userId = socket.data.user.sub;
  socket.on("friends:status",(payload={},ack=()=>{})=>{
    const ids=Array.isArray(payload.userIds)?payload.userIds:[];
    const statuses=Object.fromEntries(ids.map(id=>{
      let roomCode=null;
      for(const room of rooms.values()) if(room.players.some(p=>p.id===id)){roomCode=room.code;break;}
      return [id,{online:Boolean(roomCode),roomCode}];
    }));
    ack({ok:true,statuses});
  });
  socket.on("room:create",(payload={},ack=()=>{}) => {
    const code = roomCode();
    const playerName = String(payload.name || "").trim().slice(0, 20) || socket.data.user.name || "Joueur";
    const maxPlayers = Math.max(2, Math.min(8, Number(payload.maxPlayers ?? payload.settings?.maxPlayers ?? 4) || 4));
    const room = { code, visibility:payload.visibility || "private", hostId:userId, settings:{turnTimerSeconds:Number(payload.settings?.turnTimerSeconds ?? 30),sevenPenalty:Number(payload.settings?.sevenPenalty ?? 2),lionPenalty:Number(payload.settings?.lionPenalty ?? 4),attackStacking:payload.settings?.attackStacking !== false,twoWild:payload.settings?.twoWild !== false,bestOf:payload.settings?.bestOf || 3,maxPlayers}, players:[{id:userId,name:playerName,avatar:socket.data.user.picture || null,seat:0,connected:true,socketId:socket.id,spectating:false}], currentRound:null, replayHistory:null };
    rooms.set(code,room); socket.join(code); ack({ok:true,code,myId:userId,room:publicRoom(room)});
  });
  socket.on("room:join",(payload={},ack=()=>{}) => {
    const room = rooms.get(String(payload.code || "").toUpperCase());
    if (!room) return ack({ok:false,error:"Room not found"});
    const playerName = String(payload.name || "").trim().slice(0, 20) || socket.data.user.name || "Joueur";
    let p = room.players.find(x => x.id === userId);
    if (!p) {
      if (room.players.length >= room.settings.maxPlayers) return ack({ok:false,error:"Room is full"});
      p = {id:userId,name:playerName,avatar:socket.data.user.picture || null,seat:room.players.length,connected:true,spectating:false};
      room.players.push(p);
    } else if (playerName) {
      p.name = playerName;
    }
    p.connected=true; p.socketId=socket.id; socket.join(room.code); emitRoom(io,room); ack({ok:true,code:room.code,myId:userId,room:publicRoom(room)});
  });
  socket.on("room:start",(payload={},ack=()=>{}) => {
    const room = rooms.get(String(payload.code || "").toUpperCase());
    if (!room || room.hostId !== userId) return ack({ok:false,error:"Only the host can start"});
    if (room.players.length < 2) return ack({ok:false,error:"Il faut au moins 2 joueurs"});
    room.match = createMatch(room.players.map(p=>({id:p.id,name:p.name})), room.settings);
    startNextRound(room.match);
    room.currentRound = room.match.currentRound;
    emitGame(io,room); scheduleTimer(io,room); ack({ok:true});
  });
  socket.on("game:nextRound",(payload={},ack=()=>{}) => {
    const room = rooms.get(String(payload.code || "").toUpperCase());
    if (!room || !room.match || room.match.matchOver) return ack({ok:false,error:"Cannot start next round"});
    if (room.currentRound && !room.currentRound.gameOver) return ack({ok:false,error:"Round still active"});
    startNextRound(room.match);
    room.currentRound = room.match.currentRound;
    emitGame(io,room); scheduleTimer(io,room); ack({ok:true});
  });
  function roundIndex(room, uid) {
    return room.currentRound?.players?.findIndex(p => p.id === uid) ?? -1;
  }
  function rejectSpectator(room,index,ack) { if (spectating(room,index)) { ack({ok:false,error:"Spectateur"}); return true; } return false; }
  socket.on("game:play",(payload={},ack=()=>{}) => {
    const room = rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const roomIdx=playerIndex(room,userId); if(roomIdx<0||rejectSpectator(room,roomIdx,ack))return;
    const idx=roundIndex(room,userId); if(idx<0)return ack({ok:false,error:"Spectateur"});
    const result=playCards(room.currentRound,idx,payload.indexes,payload.suit); ack(result.valid?{ok:true}:{ok:false,error:result.reason}); if(result.valid){handleMaybeRoundEnd(io,room);emitGame(io,room);if(!room.currentRound.gameOver)scheduleTimer(io,room);}
  });
  socket.on("game:draw",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const roomIdx=playerIndex(room,userId); if(roomIdx<0||rejectSpectator(room,roomIdx,ack))return;
    const idx=roundIndex(room,userId); if(idx<0)return ack({ok:false,error:"Spectateur"});
    const result=drawCard(room.currentRound,idx); ack(result.valid?{ok:true,playable:result.playable}:{ok:false,error:result.reason}); if(result.valid)emitGame(io,room);
  });
  socket.on("game:pass",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const roomIdx=playerIndex(room,userId); if(roomIdx<0||rejectSpectator(room,roomIdx,ack))return;
    const idx=roundIndex(room,userId); if(idx<0)return ack({ok:false,error:"Spectateur"});
    if(passTurn(room.currentRound,idx)){handleMaybeRoundEnd(io,room);emitGame(io,room);if(!room.currentRound.gameOver)scheduleTimer(io,room);ack({ok:true});}
  });
  socket.on("game:acceptAttack",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const roomIdx=playerIndex(room,userId); if(roomIdx<0||rejectSpectator(room,roomIdx,ack))return;
    const idx=roundIndex(room,userId); if(idx<0)return ack({ok:false,error:"Spectateur"});
    const result=acceptAttack(room.currentRound,idx); ack(result.valid?{ok:true,drawn:result.drawn}:{ok:false,error:result.reason}); if(result.valid){handleMaybeRoundEnd(io,room);emitGame(io,room);if(!room.currentRound.gameOver)scheduleTimer(io,room);}
  });
  socket.on("game:emote",(payload={}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room||!["😂","😤","🔥","👍"].includes(payload.emote))return;
    io.to(room.code).emit("game:emote",{playerId:userId,emote:payload.emote});
  });
  socket.on("game:announceLastCard",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const index=playerIndex(room,userId); if(index<0||rejectSpectator(room,index,ack))return;
    const result=announceLastCard(room.currentRound,index); ack(result); if(result.ok)io.to(room.code).emit("game:lastCardAnnounced",{playerId:userId});
  });
  socket.on("game:catchMissedAnnouncement",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room?.currentRound)return ack({ok:false,error:"Game not started"});
    const index=playerIndex(room,userId); if(index<0||rejectSpectator(room,index,ack))return;
    const targetIndex=room.players.findIndex(p=>p.id===payload.targetPlayerId); if(targetIndex<0)return ack({ok:false,error:"Rien à signaler."});
    const result=catchMissedAnnouncement(room.currentRound,index,targetIndex); ack(result); if(result.ok){emitGame(io,room);io.to(room.code).emit("game:penaltyApplied",{targetPlayerId:payload.targetPlayerId,amount:2,reason:"missed-announcement"});}
  });
  socket.on("game:requestReplay",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); ack({ok:true,history:room?.replayHistory || room?.currentRound?.history || []});
  });
  socket.on("voice:start",(payload={},ack=()=>{})=>{
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room)return ack({ok:false,error:"Room not found"});
    if(room.activeSpeakerId && room.activeSpeakerId!==userId)return ack({ok:false,error:"Someone else is speaking"});
    room.activeSpeakerId=userId;
    clearTimeout(room.voiceTimer);
    room.voiceTimer=setTimeout(()=>{room.activeSpeakerId=null;io.to(room.code).emit("voice:speaking",{playerId:userId,speaking:false});},10000);
    io.to(room.code).emit("voice:speaking",{playerId:userId,speaking:true});
    ack({ok:true});
  });
  socket.on("voice:chunk",(payload={})=>{
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room || room.activeSpeakerId!==userId)return;
    socket.to(room.code).emit("voice:chunk",{playerId:userId,chunk:payload.chunk,mimeType:payload.mimeType || "audio/webm"});
  });
  socket.on("voice:stop",(payload={},ack=()=>{})=>{
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room)return ack&&ack({ok:false,error:"Room not found"});
    if(room.activeSpeakerId===userId){clearTimeout(room.voiceTimer);room.voiceTimer=null;room.activeSpeakerId=null;io.to(room.code).emit("voice:speaking",{playerId:userId,speaking:false});}
    ack&&ack({ok:true});
  });
  socket.on("game:rematch",(payload={},ack=()=>{}) => {
    const room=rooms.get(String(payload.code||"").toUpperCase()); if(!room||room.hostId!==userId)return ack({ok:false,error:"Only the host can start"});
    const code=roomCode(); const rematch={...room,code,hostId:room.hostId,players:room.players.map(p=>({...p,socketId:null,connected:false,spectating:false})),currentRound:null,replayHistory:null};
    rooms.set(code,rematch); io.to(room.code).emit("game:rematchReady",{newCode:code}); ack({ok:true,newCode:code});
  });
  socket.on("disconnect",()=>{ for(const room of rooms.values()){ const p=room.players.find(x=>x.socketId===socket.id); if(p){p.connected=false;p.socketId=null;emitRoom(io,room);} if(room.activeSpeakerId===userId){clearTimeout(room.voiceTimer);room.activeSpeakerId=null;io.to(room.code).emit("voice:speaking",{playerId:userId,speaking:false});} } });
});

httpServer.listen(PORT, "0.0.0.0", () => console.log(`Check game server listening on http://0.0.0.0:${PORT}`));
