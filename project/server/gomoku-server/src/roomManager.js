import { WebSocket } from 'ws';

const BOARD_SIZE = 15;

export class RoomManager {
    constructor() {
        // roomId -> room
        this.rooms = new Map();
        // clientId -> roomId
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
     * create a room
     */
    createRoom(client, customRoomId = null) {
        this.leaveCurrentRoom(client);

        const roomId = customRoomId || this.generateRoomId();
        if (this.rooms.has(roomId)) {
            return { ok: false, message: `The room #${roomId} alreay exist` };
        }
        console.log(`create a new room #${roomId}，userID: ${client.id}`);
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
     * join a room
     */
    joinRoom(client, roomId, { asSpectator = false } = {}) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return { ok: false, message: `The room #${roomId} does not exist` };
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

        // as a spectator to join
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

        // started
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
     * leave the room
     */
    leaveCurrentRoom(client) {
        const roomId = client.roomId || this.clientRoomMap.get(client.id);
        if (!roomId) return { ok: false, message: `The room #${roomId} does not exist` };;

        const room = this.rooms.get(roomId);
        this.clientRoomMap.delete(client.id);
        client.roomId = null;
        const prevRole = client.role;
        client.role = null;

        if (!room) return { ok: false, message: `The room #${roomId} does not exist` };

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
            }, client.id);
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

        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        //console.log(list);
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
     * disconnect
     */
    handleDisconnect(client) {
        return this.leaveCurrentRoom(client);
    }

    /**
     * clear the room
     */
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
     * broadcast the message to everyone who is in the room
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
     * Build a snapshot of the room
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


