import type { OB11Message, OB11PostSendMsg } from '../compat/napcat-onebot';
import type { NapCatPluginContext } from '../compat/napcat-plugin-types';
import { pluginState } from '../core/state';
import { fetchRoomList } from '../services/aci-cn-public-api';

const cooldownMap = new Map<string, number>();
const DEFAULT_COMMUNICATION_ID = 'NPWR04428_00';
const ROOM_CATEGORY_ORDER = ['合作战役', '特别活动', '其他'] as const;
const ROOM_BASE_FLAG_BIT = 0x04000000;
const ROOM_SORTIE_FLAG_BIT = 0x10000000;

const ROOM_CATEGORY_MAP: Record<number, string> = {
    1: '合作战役',
    11: '特别活动',
};

const ROOM_MODE_MAP: Record<number, string> = {
    1: '分数团队死斗',
    2: '合作战役',
    3: '舰队攻略战',
    4: '钻圈争夺战',
};

interface RoomIntAttrItem {
    id?: unknown;
    num?: unknown;
}

interface RoomMemberBinAttrInternalItem {
    data?: {
        id?: unknown;
        data?: unknown;
    };
    updateDate?: unknown;
}

interface RoomMemberItem {
    teamId?: unknown;
    roomMemberBinAttrInternal?: unknown;
}

interface DecodedRoomRule {
    category: string;
    gameMode: string;
    actualMaxPlayerCount: number | null;
    botCount: number;
    statusLabel: string;
}

function getCooldownRemaining(groupId: number | string, command: string): number {
    const cdSeconds = pluginState.config.cooldownSeconds ?? 0;
    if (cdSeconds <= 0) return 0;

    const key = `${groupId}:${command}`;
    const expireTime = cooldownMap.get(key);
    if (!expireTime) return 0;

    const remaining = Math.ceil((expireTime - Date.now()) / 1000);
    if (remaining <= 0) {
        cooldownMap.delete(key);
        return 0;
    }
    return remaining;
}

function setCooldown(groupId: number | string, command: string): void {
    const cdSeconds = pluginState.config.cooldownSeconds ?? 0;
    if (cdSeconds <= 0) return;
    cooldownMap.set(`${groupId}:${command}`, Date.now() + cdSeconds * 1000);
}

function formatObjectBlock(title: string, data: Record<string, unknown> | undefined): string[] {
    const lines = [`[${title}]`];
    if (!data || Object.keys(data).length === 0) {
        lines.push('无');
        return lines;
    }

    for (const [key, value] of Object.entries(data)) {
        lines.push(`${key}: ${JSON.stringify(value)}`);
    }
    return lines;
}

function getRoomIntAttr(roomDataExternal: Record<string, unknown> | undefined, attrId: number): number | null {
    const attrs = roomDataExternal?.roomSearchableIntAttrExternal;
    if (!Array.isArray(attrs)) return null;

    const target = attrs.find((item): item is RoomIntAttrItem => {
        if (!item || typeof item !== 'object') return false;
        return (item as RoomIntAttrItem).id === attrId;
    });

    if (!target || typeof target.num !== 'number' || !Number.isFinite(target.num)) {
        return null;
    }

    return Math.trunc(target.num);
}

function getRoomMemberList(roomDataInternal: Record<string, unknown> | undefined): RoomMemberItem[] {
    const memberList = roomDataInternal?.memberList;
    return Array.isArray(memberList) ? memberList as RoomMemberItem[] : [];
}

function getRoomStartedAtMs(roomDataInternal: Record<string, unknown> | undefined): number | null {
    const memberList = getRoomMemberList(roomDataInternal);
    const firstMember = memberList[0];
    const binAttrs = Array.isArray(firstMember?.roomMemberBinAttrInternal)
        ? firstMember.roomMemberBinAttrInternal as RoomMemberBinAttrInternalItem[]
        : [];
    const firstBinAttr = binAttrs[0];
    const updateDate = firstBinAttr?.updateDate;
    if (typeof updateDate !== 'number' || !Number.isFinite(updateDate)) {
        return null;
    }

    // RPCN updateDate uses a .NET-style epoch but stores a 17-digit value in practice.
    // Empirically it matches "ticks / 10", so convert back before deriving Unix ms.
    const dotNetEpochInRpcnUnits = 62135596800000000;
    const unixMs = Math.floor((updateDate - dotNetEpochInRpcnUnits) / 1000);
    return Number.isFinite(unixMs) ? unixMs : null;
}

function hasFlagBit(flagAttr: number | null, bit: number): boolean {
    return flagAttr !== null && (flagAttr & bit) === bit;
}

function buildRoomStatusLabel(
    roomDataExternal: Record<string, unknown> | undefined,
    roomDataInternal: Record<string, unknown> | undefined
): string {
    const memberList = getRoomMemberList(roomDataInternal);
    const externalFlagAttr = typeof roomDataExternal?.flagAttr === 'number' ? roomDataExternal.flagAttr : null;
    const internalFlagAttr = typeof roomDataInternal?.flagAttr === 'number' ? roomDataInternal.flagAttr : null;
    const hasSortieFlag = hasFlagBit(externalFlagAttr, ROOM_SORTIE_FLAG_BIT) || hasFlagBit(internalFlagAttr, ROOM_SORTIE_FLAG_BIT);
    const hasBaseRoomFlag = hasFlagBit(externalFlagAttr, ROOM_BASE_FLAG_BIT) || hasFlagBit(internalFlagAttr, ROOM_BASE_FLAG_BIT);
    const hasAssignedTeams = memberList.some((member) => typeof member.teamId === 'number' && member.teamId !== 0);
    const isWaiting = !hasSortieFlag || !hasAssignedTeams || !hasBaseRoomFlag;
    if (isWaiting) {
        return '[等待加入]';
    }

    const startedAtMs = getRoomStartedAtMs(roomDataInternal);
    if (startedAtMs === null) {
        return '[已出击]';
    }

    const elapsedMinutes = Math.max(0, Math.floor((Date.now() - startedAtMs) / 60000));
    return `[已出击${elapsedMinutes}分钟]`;
}

function decodeRoomRule(roomDataExternal: Record<string, unknown> | undefined): DecodedRoomRule {
    const categoryId = getRoomIntAttr(roomDataExternal, 80);
    const gameModeId = getRoomIntAttr(roomDataExternal, 83);
    const encodedMaxPlayerCount = getRoomIntAttr(roomDataExternal, 81);

    const actualMaxPlayerCount = encodedMaxPlayerCount === null
        ? null
        : Math.max(0, encodedMaxPlayerCount % 100) || null;
    const hasNoBotFlag = encodedMaxPlayerCount !== null && Math.floor(encodedMaxPlayerCount / 100) >= 1;
    const botCount = actualMaxPlayerCount === null || hasNoBotFlag
        ? 0
        : Math.max(0, 8 - actualMaxPlayerCount);

    return {
        category: categoryId !== null ? (ROOM_CATEGORY_MAP[categoryId] ?? '其他') : '其他',
        gameMode: gameModeId !== null ? (ROOM_MODE_MAP[gameModeId] ?? '其他') : '其他',
        actualMaxPlayerCount,
        botCount,
        statusLabel: '[等待加入]',
    };
}

function buildRoomSummaryLine(room: Awaited<ReturnType<typeof fetchRoomList>>['roomList'][number]): string {
    const decodedRule = decodeRoomRule(room.roomInfo?.roomDataExternal);
    const maxPlayerCount = decodedRule.actualMaxPlayerCount ?? room.maxPlayerCount;
    const botLabel = decodedRule.botCount > 0 ? `(+${decodedRule.botCount} Bot)` : '';
    const statusLabel = buildRoomStatusLabel(room.roomInfo?.roomDataExternal, room.roomInfo?.roomDataInternal);

    return `• ${statusLabel} ${room.currentPlayerCount}/${maxPlayerCount}${botLabel} [${decodedRule.gameMode}] 房主：${room.hostPlayerName}`;
}

function buildHelpText(prefix: string): string {
    return [
        '[ACI-CN 机器人帮助]',
        `${prefix}help | ${prefix}帮助 - 显示机器人帮助`,
        `${prefix}room | ${prefix}房间 - 显示 ACI-CN 在线人数与房间列表`,
    ].join('\n');
}

async function buildRoomText(showRoomDetails: boolean): Promise<string> {
    const roomList = await fetchRoomList(
        pluginState.config.aciCnRpcnPublicApiHost,
        pluginState.config.aciCnRpcnPublicApiPort,
        DEFAULT_COMMUNICATION_ID
    );

    const lines: string[] = [
        `ACI-CN 在线人数：${roomList.playerCount}`,
    ];

    if (roomList.roomList.length === 0) {
        lines.push('当前没有开放房间');
        return lines.join('\n');
    }

    const groupedRooms = new Map<string, typeof roomList.roomList>();
    for (const category of ROOM_CATEGORY_ORDER) {
        groupedRooms.set(category, []);
    }

    roomList.roomList.forEach((room) => {
        const category = decodeRoomRule(room.roomInfo?.roomDataExternal).category;
        const bucket = groupedRooms.get(category) ?? [];
        bucket.push(room);
        if (!groupedRooms.has(category)) {
            groupedRooms.set(category, bucket);
        }
    });

    ROOM_CATEGORY_ORDER.forEach((category) => {
        const rooms = groupedRooms.get(category) ?? [];
        if (rooms.length === 0) return;

        lines.push(`[${category}]`);
        rooms.forEach((room) => {
            lines.push(buildRoomSummaryLine(room));
            if (showRoomDetails) {
                lines.push(...formatObjectBlock('RoomDataExternal', room.roomInfo?.roomDataExternal));
                lines.push(...formatObjectBlock('RoomDataInternal', room.roomInfo?.roomDataInternal));
            }
        });
    });

    return lines.join('\n');
}

export async function sendReply(
    ctx: NapCatPluginContext,
    event: OB11Message,
    message: OB11PostSendMsg['message']
): Promise<boolean> {
    try {
        const params: OB11PostSendMsg = {
            message,
            message_type: event.message_type,
            ...(event.message_type === 'group' && event.group_id
                ? { group_id: String(event.group_id) }
                : {}),
            ...(event.message_type === 'private' && event.user_id
                ? { user_id: String(event.user_id) }
                : {}),
        };
        await ctx.actions.call('send_msg', params, ctx.adapterName, ctx.pluginManager.config);
        return true;
    } catch (error) {
        pluginState.logger.error('发送回复失败', error);
        return false;
    }
}

function isGroupAllowed(event: OB11Message): boolean {
    if (event.message_type !== 'group' || event.group_id === undefined) return true;
    return pluginState.isGroupEnabled(String(event.group_id));
}

function isPrivateAllowed(event: OB11Message): boolean {
    if (event.message_type !== 'private') return true;
    if (pluginState.isAdmin(event.user_id)) return true;
    return pluginState.config.allowPrivateMessages;
}

async function checkCooldown(
    ctx: NapCatPluginContext,
    event: OB11Message,
    command: string
): Promise<boolean> {
    if (event.message_type !== 'group' || event.group_id === undefined) return true;
    const remaining = getCooldownRemaining(event.group_id, command);
    if (remaining <= 0) return true;
    await sendReply(ctx, event, `该命令冷却中，请等待 ${remaining} 秒后再试。`);
    return false;
}

export async function handleMessage(ctx: NapCatPluginContext, event: OB11Message): Promise<void> {
    try {
        const rawMessage = event.raw_message?.trim() || '';
        if (!rawMessage) return;

        const prefix = pluginState.config.commandPrefix || '.';
        if (!rawMessage.startsWith(prefix)) return;

        if (!isGroupAllowed(event)) return;
        if (!isPrivateAllowed(event)) return;

        const args = rawMessage.slice(prefix.length).trim().split(/\s+/).filter(Boolean);
        const subCommand = args[0]?.toLowerCase() || '';
        if (!subCommand) return;

        switch (subCommand) {
            case 'help':
            case '帮助': {
                await sendReply(ctx, event, buildHelpText(prefix));
                pluginState.incrementProcessed();
                return;
            }

            case 'room':
            case '房间': {
                const canProceed = await checkCooldown(ctx, event, 'room');
                if (!canProceed) return;

                try {
                    const showRoomDetails = event.message_type === 'private' && pluginState.isAdmin(event.user_id);
                    const reply = await buildRoomText(showRoomDetails);
                    await sendReply(ctx, event, reply);
                    if (event.message_type === 'group' && event.group_id !== undefined) {
                        setCooldown(event.group_id, 'room');
                    }
                    pluginState.incrementProcessed();
                } catch (error) {
                    pluginState.logger.error('获取房间列表失败', error);
                    await sendReply(ctx, event, `获取房间列表失败：${error instanceof Error ? error.message : String(error)}`);
                }
                return;
            }

            default:
                return;
        }
    } catch (error) {
        pluginState.logger.error('处理消息时发生错误', error);
    }
}
