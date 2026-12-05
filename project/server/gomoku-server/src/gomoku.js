export class Gomoku {

     BOARD_SIZE = 15;

     COUNT_TO_WIN = 5;

     DIRECTIONS = [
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
    ];

    countPoints(board, startRow, startCol, dirRow, dirCol, roleID) {
        let count = 0;
        let row = parseInt(startRow) + dirRow;
        let col = parseInt(startCol) + dirCol;
        while (row >= 0 && row < this.BOARD_SIZE && col >= 0 && col < this.BOARD_SIZE) {
            if (board[row][col] === roleID) {
                count++;
            } else {
                break;
            }
            row += dirRow;
            col += dirCol;
        }
        return count;
    }

    checkWin(room, row, col, client) {
        const roleID = client.roleID;
        console.log(`Checking win for roleID ${roleID} at position (${row}, ${col})`);
        for (const [dir1, dir2] of this.DIRECTIONS) {
            // Check in both directions
            if (this.countPoints(room.board, row, col, dir1[0], dir1[1], roleID) + this.countPoints(room.board, row, col, dir2[0], dir2[1], roleID) + 1 >= this.COUNT_TO_WIN) {
                return true;
            }
        }
        return false;
    }

    /* move */
    handleMove(client, room, msg) {
        if (!room) {
            return { ok: false, message: `Room does not exist` };;
        }
        const { row, col } = msg.data;
        if (room.board[row][col] !== null) {
            return { ok: false, message: `This position is already occupied` };
        }
        room.board[row][col] = client.roleID;

        //console.log(room.board);
        // check win
        const winner = this.checkWin(room, row, col, client);
        return {
            ok: true,
            room,
            row,
            col,
            roleID: client.roleID,
            currentRole: client.role,
            winner: winner ? client.role : null,
            turn: client.role === 'black' ? 'white' : 'black',
        };
    }

    /* reset game */
    resetGame(room, client) {
        room.board = Array.from({ length: this.BOARD_SIZE }, () => Array(this.BOARD_SIZE).fill(null));
        return {
            ok: true,
            room,
            roleID: client.roleID,
            currentRole: client.role,
            winner: null,
            turn: 'black',
        };
    }

    returnJsonMessage(type, data, code = 0) {
        return {
            type: type,
            data: {code, ...data}
        };
    }
}