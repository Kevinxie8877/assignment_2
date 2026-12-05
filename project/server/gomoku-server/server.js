import { WebSocketServer, WebSocket } from 'ws';
import { RoomManager } from './src/roomManager.js';
import { Gomoku } from './src/gomoku.js';

const PORT = process.env.PORT || 8080;

// 创建 WebSocket 服务端并监听端口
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

    console.log(`[连接建立] ${clientId} (${req.socket.remoteAddress || 'unknown'})`);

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

            // 通知房间其他人有新成员加入；若凑齐两人则广播开局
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
            sendJson(ws, 'left', { roomId: res.room.roomId, prevRole: res.prevRole });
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
        console.log(`[连接断开] ${clientId}, code=${code}, reason=${reason.toString() || '无'}`);
        rooms.leaveCurrentRoom(clientInfo);
        handleDisconnect(ws, clientInfo);
        rooms.broadcastRoomList(wss);
    });

    ws.on('error', (err) => {
        console.error(`[连接异常] ${clientId}:`, err.message);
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
            console.log(`[心跳超时断开] ${info.id}`);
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

console.log(`五子棋 WebSocket 服务端已启动: ws://0.0.0.0:${PORT}`);