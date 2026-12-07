const Gomoku = {

    ws: null, // WebSocket connection

    gameData: {
        playerStatus: null, // 'WAITING' | 'PLAYING' | 'FINISHED' null
        currentPlayer: 0, // current player index
        room_id: null,
        board: [],
        pointMap: new Map(),
        currentTurn: 'black', // current turn: 'black' or 'white'
        myRole: null, // 'black' | 'white' | 'spectator'
        myRoleID: null, // 0 | 1 | null
        currentLastMoveEl: null,
    },

    init() {

        this.connectToServer();

        this.createBoard();
    },

    connectToServer() {
        this.ws = new WebSocket('wss://game.smart-wh.com/ws');

        this.ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);

            console.log(msg);
            switch (msg.type) {
                case 'connected':
                    console.log(`Connected, client ID: ${msg.data.clientId}`);
                    break;
                case 'joined':
                    this.gameData.room_id = msg.data.roomId;
                    this.gameData.playerStatus = msg.data.status;
                    this.gameData.myRole = msg.data.role;
                    this.gameData.myRoleID = msg.data.roleID;
                    this.gameData.currentTurn = msg.data.turn;
                    this.createBoard();
                    if (msg.data.board) this.renderFullBoard(msg.data.board); // reset the board
                    this.setRoomState(msg.data);
                    // owner
                    if (msg.data.owner) {
                        window.showAlert('Waiting for players to join.');
                    }
                    break;
                case 'game_start':
                    this.gameData.currentTurn = msg.data.turn;
                    this.setGameStatus('PLAYING');
                    this.setRoomState(msg.data);
                    window.showAlert('Game started');
                    break;
                case 'member_joined':
                    if (msg.data.board) {
                        this.renderFullBoard(msg.data.board); // init the board
                    }
                    break;

                case 'moved':
                    // move
                    this.movePieceOnUI(msg);
                    break;
                case 'member_left':
                    this.memberLeft(msg.data);
                    break;
                case 'game_reset':
                    this.gameData.currentTurn = msg.data.turn;
                    this.setGameStatus('PLAYING');
                    this.setRoomState(msg.data);
                    break;
                case 'room_list':
                    this.renderRoomList(msg.rooms); // update the room list
                    break;
                case 'error':
                    showAlert(msg.data.message);
                    break;
                default:
                    console.warn(msg);
            }
        };
    },

    // base config
    CONFIG: {
        grid_size: 15, // number of rows and columns
        cell_size: 40, // size of each cell in pixels
        countToWin: 5, // how many in a row to win
    },

    // players 
    PLAYERS: [
        { name: 'X', color: 'black' },
        { name: 'O', color: 'white' }
    ],

    // check win directions: horizontal, vertical, diagonal
    DIRECTIONS: [
        [ //horizontal
            [0, 1],
            [0, -1],
        ],
        [ //vertical
            [1, 0],
            [-1, 0],
        ],
        [ //diagonal
            [1, 1],
            [-1, -1],
        ],
        [ //anti-diagonal
            [1, -1],
            [-1, 1],
        ],
    ],

    setGameStatus(status) {
        this.gameData.playerStatus = status;
    },

    getGameStatus() {
        return this.gameData.playerStatus;
    },

    resetGame: function () {
        this.gameData.board = [];
        this.setGameStatus('WAITING');
        this.createBoard();

        this.sendMessage('reset_game', {});
    },

    getPointKey(row, col) {
        return `${row},${col}`;
    },

    getPoint(row, col) {
        return this.gameData.pointMap.get(this.getPointKey(row, col)) || null;
    },

    // 2. initialize
    createBoard() {
        const boardEl = document.getElementById('board');
        // clear previous board and preview
        boardEl.innerHTML = '';

        const stars = [
            { row: 3, col: 3 }, { row: 3, col: 11 },
            { row: 7, col: 7 },
            { row: 11, col: 3 }, { row: 11, col: 11 }
        ];
        stars.forEach(s => {
            const star = document.createElement('div');
            star.className = 'star-point';
            star.style.left = `${s.col * this.CONFIG.cell_size}px`;
            star.style.top = `${s.row * this.CONFIG.cell_size}px`;
            boardEl.appendChild(star);
        });

        //init pointMap
        this.gameData.pointMap.clear();

        // render the board
        for (let r = 0; r < this.CONFIG.grid_size; r++) {
            for (let c = 0; c < this.CONFIG.grid_size; c++) {
                const point = document.createElement('div');
                point.className = 'intersection';
                point.style.left = `${c * this.CONFIG.cell_size}px`;
                point.style.top = `${r * this.CONFIG.cell_size}px`;

                point.dataset.row = r;
                point.dataset.col = c;

                if (!this.gameData.board[r]) {
                    this.gameData.board[r] = [];
                }
                this.gameData.board[r][c] = null;

                point.addEventListener('click', (e) => this.handleColumnClick(e));
                boardEl.appendChild(point);
                this.gameData.pointMap.set(this.getPointKey(r, c), point);
            }
        }
    },

    sendMessage(type, data) {
        this.ws.send(JSON.stringify({
            type: type,
            data: data
        }));
    },

    // click event handler for dropping a piece into a column
    handleColumnClick(e) {

        if (this.gameData.room_id === null) {
            window.showAlert('Please create or join a room!');
            return;
        }
        // check status
        if (this.getGameStatus() === 'FINISHED') {
            window.showAlert('Game over! Please reset the game.');
            return;
        }

        if (this.getGameStatus() === 'WAITING') {
            window.showAlert('Waiting for another player to join...');
            return;
        }

        // not my turn
        if (this.gameData.myRole !== this.gameData.currentTurn) {
            if (this.gameData.myRole === 'spectator') {
                showAlert('You are a spectator. Please wait for the game to finish.');
            } else {
                showAlert('Not your turn! Please wait for your turn.');
            }
            return;
        }
        const point = e.currentTarget;

        if (point.classList.contains('has-piece')) return;

        // send move request to server
        let msg = {
            roomId: this.gameData.room_id,
            row: point.dataset.row,
            col: point.dataset.col,
            player: this.gameData.myRoleID // 0 for black, 1 for white
        }
        this.sendMessage('move', msg);
    },

    renderFullBoard(board) {
        for (let r = 0; r < this.CONFIG.grid_size; r++) {
            for (let c = 0; c < this.CONFIG.grid_size; c++) {
                const roleID = board[r][c];
                if (roleID !== null) {
                    const point = this.getPoint(r, c);
                    if (point && !point.classList.contains('has-piece')) {
                        const piece = document.createElement('div');
                        piece.className = `piece ${roleID === 0 ? 'black' : 'white'}`;
                        point.appendChild(piece);
                        point.classList.add('has-piece');
                    }
                }
            }
        }
    },

    movePieceOnUI(msg) {
        const { row, col, roleID, currentRole, winner } = msg.data;
        const point = this.getPoint(row, col);
        if (!point) return;

        const self = this;
        // remove the last point style
        if (this.gameData.currentLastMoveEl) {
            this.gameData.currentLastMoveEl.classList.remove('is-last-move');
            this.gameData.currentLastMoveEl = null;
        }
        // create piece node
        const piece = document.createElement('div');
        piece.className = `piece ${currentRole}`;
        point.appendChild(piece);
        point.classList.add('has-piece','is-last-move');
        this.gameData.currentLastMoveEl = point;

        this.gameData.board[row][col] = roleID;
        this.gameData.currentTurn = msg.data.turn;
        // check win
        if (winner) {
            this.setGameStatus('FINISHED');
            let smsg = winner === this.gameData.myRole ? `You (${winner}) win!` : `Player ${winner} wins!`;
            console.log(this.gameData.myRole);
            
            if (this.gameData.myRole === 'spectator') {
                setTimeout(function() { self.createBoard() }, 3000);
                showAlert(smsg);
            } else {
                showAlert(`${smsg}, \n Do you want to play again?`, function () {
                    self.resetGame();
                }, function() {
                    self.leaveRoom(true);
                });
            }
            return;
        }
    },

    renderRoomList(rooms) {
        let roomList = '';
        let roomContainer = $('#roomContainer');
        roomContainer.innerHTML = '';
        for (let i = 0; i < rooms.length; i++) {
            let room = rooms[i];
            // show join
            let join = true;
            let btn_text = 'Join';
            if (room.roomId == this.gameData.room_id) {
                join = false;
            } else if (room.playerCount >= 2) {
                join = false;
                btn_text = 'Full';
            }

            roomList += `<div class="room-card" data-room-id="${room.roomId}">
                            <div class="room-info">
                                <span class="room-name">Room #${room.roomId}</span>
                                <span class="room-status">${room.playerCount}/${room.maxPlayers} Players</span>
                            </div>
                            <div class="room-card-actions">
                                <button type="button" class="btn btn-secondary btn-sm action-join-direct" ${join == false ? 'disabled' : ''}>${btn_text}</button>
                                <button type="button" class="btn btn-ghost btn-sm action-spectate-direct">Spectate</button>
                            </div>
                        </div>`;
        }
        roomContainer.innerHTML = roomList;
    },

    setRoomState(data) {
        if (data.roomId) $('#statusRoom').innerHTML = data.roomId;
        if (data.role) $('#statusRole').innerHTML = data.role;
    },

    createRoom(roomId) {
        this.sendMessage('create_room', { roomId: roomId });
    },

    joinRoom(targetId) {
        if (!targetId) {
            showAlert('Please enter the room code');
            return;
        }
        if (this.gameData.room_id) {
            showAlert(`You are already in a room #${this.gameData.room_id}`);
            return;
        }
        console.log('enter a room', targetId);
        this.sendMessage('join_room', { roomId: targetId });

    },

    spectateRoom(targetId) {
        this.sendMessage('join_room', { roomId: targetId, asSpectator: true });
    },

    memberLeft(data) {
        showAlert(`Opponent ${data.prevRole} left the room`);
        this.gameData.room_id = null;
        this.gameData.myRole = null;
        this.gameData.myRoleID = null;
        this.gameData.playerStatus = null;
        this.createBoard();
    },

    leaveRoom(reset) {
        const self = this;
        if (this.gameData.room_id && (this.gameData.myRole == 'black' || this.gameData.myRole == 'white') && this.gameData.playerStatus == 'PLAYING') {
            showAlert('You are currently in a game; are you sure you want to leave?', function () {
                self.sendMessage('leave_room', {});
                console.log('leave a room', self.gameData.room_id);
                self.gameData.room_id = null;
                self.gameData.myRole = null;
                self.gameData.myRoleID = null;
                self.gameData.playerStatus = null;
                self.createBoard();
            }, function() {
                if(reset) {
                    self.createBoard();
                }
            });
        } else {
            self.sendMessage('leave_room', {});
            console.log('leave a room', self.gameData.room_id);
            self.gameData.room_id = null;
            self.gameData.myRole = null;
            self.gameData.myRoleID = null;
            self.gameData.playerStatus = null;
            self.createBoard();
        }
    }
}

// load event
document.addEventListener('DOMContentLoaded', () => {

    Gomoku.init();

    $('#leave_room').addEventListener('click', () => Gomoku.leaveRoom());

});