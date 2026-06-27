export interface PluginConfig {
    enabled: boolean;
    debug: boolean;
    commandPrefix: string;
    cooldownSeconds: number;
    aciCnRpcnPublicApiHost: string;
    aciCnRpcnPublicApiPort: number;
    allowPrivateMessages: boolean;
    adminList: string[];
    allowGroupList: string[];
}

export interface GroupConfig {
    enabled?: boolean;
}

export interface ApiResponse<T = unknown> {
    code: number;
    message?: string;
    data?: T;
}

export interface RoomInfoBlock {
    roomDataExternal?: Record<string, unknown>;
    roomDataInternal?: Record<string, unknown>;
}

export interface RoomEntry {
    currentPlayerCount: number;
    maxPlayerCount: number;
    hostPlayerName: string;
    roomInfo?: RoomInfoBlock;
}

export interface GameRoomList {
    communicationId: string;
    playerCount: number;
    roomList: RoomEntry[];
}
