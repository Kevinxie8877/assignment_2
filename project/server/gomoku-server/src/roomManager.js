import { WebSocket } from 'ws';

const BOARD_SIZE = 15;

export class RoomManager {
    constructor() {
        // roomId -> room 对象
        this.rooms = new Map();
        // clientId -> roomId（快速定位玩家/观战者所在房间）
        this.clientRoomMap = new Map();
        this.roomSeq = 1;
    }

    createEmptyBoard() {
        return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
    }

    generateRoomId() {
        return `${String(this.roomSeq++).padStart(4, '0')}`;
    }

    getRoom(roomId) {
        return this.rooms.get(roomId) || null;
    }

    /**
     * 创建新房间并将创建者设为黑棋（房主）
     */
    createRoom(client, customRoomId = null) {
        this.leaveCurrentRoom(client);

        const roomId = customRoomId || this.generateRoomId();
        if (this.rooms.has(roomId)) {
            return { ok: false, message: `房间 ${roomId} 已存在` };
        }
        console.log(`创建新房间 ${roomId}，房主: ${client.id}`);
        const room = {
            roomId,
            status: 'WAITING', // 'WAITING' | 'PLAYING' | 'FINISHED'
            board: this.createEmptyBoard(),
            turn: 'black',
            winner: null,
            lastMove: null,
            moveCount: 0,
            players: {
                black: {
                    id: client.id,
                    ws: client.ws,
                    role: 'black'
                },
                white: null
            },
            spectators: new Map(), // clientId -> { id, ws, role: 'spectator' }
            createdAt: Date.now()
        };

        this.rooms.set(roomId, room);
        this.clientRoomMap.set(client.id, roomId);
        client.roomId = roomId;
        client.role = 'black';
        client.roleID = 0; // 0 for black, 1 for white, null for spectator

        //
        return {
            ok: true,
            room: room,
            role: client.role,
            roleID: client.roleID,
            snapshot: this.buildSnapshot(room, 'black')
        };
    }

    /**
     * 加入已有房间：
     * - 若指定 asSpectator 或黑白席位已满，则作为观战者加入
     * - 否则优先分配空缺的黑白方；凑齐两人后自动进入 PLAYING
     */
    joinRoom(client, roomId, { asSpectator = false } = {}) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return { ok: false, message: `房间 ${roomId} 不存在` };
        }

        if (client.roomId === roomId) {
            return {
                ok: true,
                room: room,
                role: client.role,
                roleID: client.roleID,
                snapshot: this.buildSnapshot(room, client.role)
            };
        }

        this.leaveCurrentRoom(client);

        let assignedRole = null;

        if (!asSpectator && room.status === 'WAITING') {
            if (!room.players.black) {
                room.players.black = { id: client.id, ws: client.ws, role: 'black' };
                assignedRole = 'black';
            } else if (!room.players.white) {
                room.players.white = { id: client.id, ws: client.ws, role: 'white' };
                assignedRole = 'white';
            }
        }

        // 席位已满、对局已开始或主动观战 -> 加入观战列表
        if (!assignedRole) {
            assignedRole = 'spectator';
            room.spectators.set(client.id, {
                id: client.id,
                ws: client.ws,
                role: 'spectator'
            });
        }

        this.clientRoomMap.set(client.id, roomId);
        client.roomId = roomId;
        client.role = assignedRole;
        client.roleID = assignedRole === 'black' ? 0 : (assignedRole === 'white' ? 1 : null);

        // 黑白双方齐备时自动开始对局
        let gameStarted = false;
        if (room.players.black && room.players.white && room.status === 'WAITING') {
            room.status = 'PLAYING';
            room.turn = 'black';
            gameStarted = true;
        }

        return {
            ok: true,
            room: room,
            role: assignedRole,
            gameStarted,
            snapshot: this.buildSnapshot(room, assignedRole)
        };
    }

    /**
     * 离开当前所在房间（主动切房或断开连接时调用）
     */
    leaveCurrentRoom(client) {
        const roomId = client.roomId || this.clientRoomMap.get(client.id);
        if (!roomId) return { ok: false, message: `房间 ${roomId} 不存在` };;

        const room = this.rooms.get(roomId);
        this.clientRoomMap.delete(client.id);
        client.roomId = null;
        const prevRole = client.role;
        client.role = null;

        if (!room) return { ok: false, message: `房间 ${roomId} 不存在` };

        let opponentLeft = false;
        let roomClosed = false;

        if (prevRole === 'black' && room.players.black?.id === client.id) {
            room.players.black = null;
            opponentLeft = true;
        } else if (prevRole === 'white' && room.players.white?.id === client.id) {
            room.players.white = null;
            opponentLeft = true;
        } else if (prevRole === 'spectator') {
            room.spectators.delete(client.id);
        }

        // 若对局进行中或已结束，某一方离开则终止对局并清理房间
        const hasAnyPlayer = Boolean(room.players.black || room.players.white);
        if (!hasAnyPlayer || (opponentLeft && room.status === 'PLAYING')) {
            this.destroyRoom(roomId);
            roomClosed = true;
        }

        const res = {
            ok: true,
            room,
            leftClientId: client.id,
            prevRole,
            opponentLeft,
            roomClosed
        };

        if(opponentLeft) {
            this.broadcast(room, {
                type: 'member_left',
                data: res
            });
        }

        return res;
    }

    getRoomList() {
        const list = [];

        for (const [roomId, room] of this.rooms.entries()) {
            const blackPlayer = room.players?.black || null;
            const whitePlayer = room.players?.white || null;

            const playerCount = (blackPlayer ? 1 : 0) + (whitePlayer ? 1 : 0);
            const maxPlayers = 2;
            const spectatorCount = room.spectators instanceof Map ? room.spectators.size : 0;

            list.push({
                roomId: room.roomId || roomId,
                status: room.status, // 'WAITING' | 'PLAYING' | 'FINISHED'
                playerCount,
                maxPlayers,
                isFull: playerCount >= maxPlayers,
                spectatorCount,
                players: {
                    black: blackPlayer ? { id: blackPlayer.id, role: blackPlayer.role } : null,
                    white: whitePlayer ? { id: whitePlayer.id, role: whitePlayer.role } : null,
                },
                createdAt: room.createdAt,
            });
        }

        // 可选：按创建时间倒序（最新创建的房间排在前面）
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        console.log(list);
        return list;
    }

    broadcastRoomList(wss) {
        const payload = JSON.stringify({
            type: 'room_list',
            rooms: this.getRoomList(),
        });

        for (const client of wss.clients) {
            if (client.readyState === 1) {
                client.send(payload);
            }
        }
    }

    /**
     * 断线清理入口，与 leaveCurrentRoom 保持一致，便于语义区分
     */
    handleDisconnect(client) {
        return this.leaveCurrentRoom(client);
    }

    destroyRoom(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return;

        if (room.players.black) {
            this.clientRoomMap.delete(room.players.black.id);
        }
        if (room.players.white) {
            this.clientRoomMap.delete(room.players.white.id);
        }
        for (const specId of room.spectators.keys()) {
            this.clientRoomMap.delete(specId);
        }

        this.rooms.delete(roomId);
        console.log(`destroyRoom: ${roomId} `);
    }

    /**
     * 向房间内所有玩家与观战者广播 JSON 消息
     */
    broadcast(room, payload, excludeClientId = null) {
        if (!room) return;

        const targets = [
            room.players.black,
            room.players.white,
            ...room.spectators.values()
        ].filter(Boolean);

        const raw = JSON.stringify(payload);
        for (const member of targets) {
            if (member.id === excludeClientId) continue;
            if (member.ws && member.ws.readyState === WebSocket.OPEN) {
                member.ws.send(raw);
            }
        }
    }

    /**
     * 构造进房/同步用的完整局面快照
     */
    buildSnapshot(room, role) {
        return {
            roomId: room.roomId,
            role, // 'black' | 'white' | 'spectator'
            status: room.status,
            board: room.board,
            turn: room.turn,
            winner: room.winner,
            lastMove: room.lastMove,
            moveCount: room.moveCount,
            players: {
                black: room.players.black ? { id: room.players.black.id } : null,
                white: room.players.white ? { id: room.players.white.id } : null
            },
            spectatorCount: room.spectators.size
        };
    }
}


