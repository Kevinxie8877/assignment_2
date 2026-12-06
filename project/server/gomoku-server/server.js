import { WebSocketServer, WebSocket } from 'ws';
import { RoomManager } from './src/roomManager.js';
import { Gomoku } from './src/gomoku.js';

const PORT = process.env.PORT || 8080;

// create a WebSocket server and listening
const wss = new WebSocketServer({ port: PORT });
const rooms = new RoomManager();
const gomoku = new Gomoku();

const clients = new Map();
let nextClientId = 1;

wss.on('connection', (ws, req) => {
    const clientId = `player_${nextClientId++}`;
    const clientInfo = {
        id: clientId,
        roomId: null,
        role: null,
        roleID: null,
        isAlive: true,
        ws: ws
    };
    clients.set(ws, clientInfo);

    console.log(`[Create a new connection] ${clientId} (${req.socket.remoteAddress || 'unknown'})`);

    ws.on('message', (rawData) => {
        let msg;
        try {
            msg = JSON.parse(rawData.toString());
        } catch (err) {
            sendJson(ws, 'error', { message: 'The JSON is invalid' });
            return;
        }

        if (msg.type === 'create_room') {
            const res = rooms.createRoom(clientInfo, msg.data.roomId);
            if (!res.ok) {
                return sendJson(ws, 'error', { type: 'error', message: res.message });
            }
            sendJson(ws, 'joined', { owner: true, roleID: res.roleID, ...res.snapshot });
            rooms.broadcastRoomList(wss);
        } else if (msg.type === 'join_room') {
            const res = rooms.joinRoom(clientInfo, msg.data.roomId, {
                asSpectator: Boolean(msg.data.asSpectator)
            });
            if (!res.ok) {
                return sendJson(ws, 'error', { type: 'error', message: res.message });
            }
            sendJson(ws, 'joined', { owner: false, roleID: res.roleID, ...res.snapshot });

            // message 
            rooms.broadcast(res.room, {
                type: 'member_joined',
                data: {
                    clientId: clientInfo.id,
                    role: res.role,
                    roleID: res.roleID,
                    status: res.room.status,
                    players: res.snapshot.players,
                    board: res.snapshot.board,
                    spectatorCount: res.room.spectators.size
                }
            }, clientInfo.id);

            if (res.gameStarted) {
                rooms.broadcast(res.room, {
                    type: 'game_start',
                    data: {
                        turn: res.room.turn
                    }
                });
            }

            rooms.broadcastRoomList(wss);
        } else if (msg.type === 'move') {
            console.log(msg);
            const res = gomoku.handleMove(clientInfo, rooms.getRoom(clientInfo.roomId), msg);
            if (!res.ok) {
                return sendJson(ws, 'error', { type: 'error', message: res.message });
            }
            //sendJson(ws, 'moved', res);
            rooms.broadcast(res.room, {
                type: 'moved',
                data: res,
            });

        } else if (msg.type === 'leave_room') {
            const res = rooms.leaveCurrentRoom(clientInfo);
            if (!res.ok) {
                return sendJson(ws, 'error', { type: 'error', message: res.message });
            }
            //sendJson(ws, 'left', { roomId: res.room.roomId, prevRole: res.prevRole });
            rooms.broadcastRoomList(wss);
        } else if (msg.type === 'reset_game') {
            const room = rooms.getRoom(clientInfo.roomId);
            if (room) {
                const res = gomoku.resetGame(room, clientInfo);
                rooms.broadcast(room, {
                    type: 'game_reset',
                    data: res
                });
            }
            rooms.broadcastRoomList(wss);
        }
        //handleMessage(ws, clientInfo, sendMsg);
    });

    ws.on('pong', () => {
        clientInfo.isAlive = true;
    });

    ws.on('close', (code, reason) => {
        console.log(`[disconnect] ${clientId}, code=${code}, reason=${reason.toString() || 'Nothing'}`);
        rooms.leaveCurrentRoom(clientInfo);
        handleDisconnect(ws, clientInfo);
        rooms.broadcastRoomList(wss);
    });

    ws.on('error', (err) => {
        console.error(`[Error] ${clientId}:`, err.message);
    });

    rooms.broadcastRoomList(wss);
});

function handleDisconnect(ws, clientInfo) {
    clients.delete(ws);
}

const heartbeatTimer = setInterval(() => {
    wss.clients.forEach((clientWs) => {
        const info = clients.get(clientWs);
        if (!info) return;

        if (info.isAlive === false) {
            console.log(`[heartbeat] ${info.id}`);
            return clientWs.terminate();
        }

        info.isAlive = false;
        clientWs.ping();
    });
}, 30000);

wss.on('close', () => {
    clearInterval(heartbeatTimer);
});

function sendJson(ws, type, payload) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, data: payload }));
    }
}

console.log(`The WebSocket server has already started: ws://0.0.0.0:${PORT}`);