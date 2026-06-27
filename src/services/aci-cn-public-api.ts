import WebSocket from 'ws';
import type { RawData } from 'ws';
import type { GameRoomList, RoomEntry } from '../types';

interface ApiEnvelope<T = Record<string, unknown>> {
    messageType?: string;
    requestID?: string;
    data?: T;
    error?: unknown;
}

type RoomListData = Record<string, {
    playerCount?: number;
    roomList?: Array<{
        currentPlayerCount?: number;
        maxPlayerCount?: number;
        hostPlayerName?: string;
        roomInfo?: {
            roomDataExternal?: Record<string, unknown>;
            roomDataInternal?: Record<string, unknown>;
        };
    }>;
}>;

function createRequestId(): string {
    return `aci-cn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeRoom(raw: NonNullable<RoomListData[string]['roomList']>[number]): RoomEntry {
    return {
        currentPlayerCount: Number(raw.currentPlayerCount ?? 0),
        maxPlayerCount: Number(raw.maxPlayerCount ?? 0),
        hostPlayerName: String(raw.hostPlayerName ?? 'Unknown'),
        roomInfo: raw.roomInfo,
    };
}

export async function fetchRoomList(
    host: string,
    port: number,
    communicationId: string,
    timeoutMs: number = 10000
): Promise<GameRoomList> {
    const requestId = createRequestId();
    const url = `ws://${host}:${port}`;

    return await new Promise<GameRoomList>((resolve, reject) => {
        const ws = new WebSocket(url);
        let finished = false;

        const done = (fn: () => void): void => {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);
            try {
                ws.close();
            } catch {
                // Ignore close errors after the request has completed.
            }
            fn();
        };

        const timeout = setTimeout(() => {
            done(() => reject(new Error(`连接 ACI-CN Public API 超时: ${url}`)));
        }, timeoutMs);

        ws.on('open', () => {
            ws.send(JSON.stringify({
                apiName: 'ACI-CN-Public-API',
                apiVersion: '1.0',
                requestID: requestId,
                messageType: 'GetRoomListRequest',
                data: {
                    communicationID: communicationId,
                },
            }));
        });

        ws.on('message', (message: RawData) => {
            try {
                const text = typeof message === 'string' ? message : message.toString();
                const response = JSON.parse(text) as ApiEnvelope<RoomListData>;

                if (response.requestID && response.requestID !== requestId) return;
                if (response.messageType !== 'GetRoomListResponse') return;
                if (response.error) {
                    done(() => reject(new Error(`ACI-CN Public API 返回错误: ${JSON.stringify(response.error)}`)));
                    return;
                }

                const roomData = response.data?.[communicationId];
                if (!roomData) {
                    done(() => reject(new Error(`未找到 ${communicationId} 的房间列表数据`)));
                    return;
                }

                done(() => resolve({
                    communicationId,
                    playerCount: Number(roomData.playerCount ?? 0),
                    roomList: Array.isArray(roomData.roomList) ? roomData.roomList.map(normalizeRoom) : [],
                }));
            } catch (error) {
                done(() => reject(error instanceof Error ? error : new Error(String(error))));
            }
        });

        ws.on('error', (error: Error) => {
            done(() => reject(error));
        });
    });
}
