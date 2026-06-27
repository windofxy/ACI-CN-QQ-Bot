import fs from 'fs';
import path from 'path';
import type { NapCatPluginContext, PluginLogger } from '../compat/napcat-plugin-types';
import { DEFAULT_CONFIG } from '../config';
import type { GroupConfig, PluginConfig } from '../types';

function isObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeIdList(value: unknown): string[] {
    if (Array.isArray(value)) {
        return Array.from(new Set(
            value
                .map((item) => String(item).trim())
                .filter(Boolean)
        ));
    }

    if (typeof value === 'string') {
        return Array.from(new Set(
            value
                .split(/[\n,]/)
                .map((item) => item.trim())
                .filter(Boolean)
        ));
    }

    return [];
}

function sanitizeConfig(raw: unknown): PluginConfig {
    if (!isObject(raw)) return { ...DEFAULT_CONFIG };

    const out: PluginConfig = { ...DEFAULT_CONFIG };

    if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
    if (typeof raw.debug === 'boolean') out.debug = raw.debug;
    if (typeof raw.commandPrefix === 'string' && raw.commandPrefix.trim()) {
        out.commandPrefix = raw.commandPrefix.trim();
    }
    if (typeof raw.cooldownSeconds === 'number' && Number.isFinite(raw.cooldownSeconds)) {
        out.cooldownSeconds = Math.max(0, Math.floor(raw.cooldownSeconds));
    }
    if (typeof raw.aciCnRpcnPublicApiHost === 'string' && raw.aciCnRpcnPublicApiHost.trim()) {
        out.aciCnRpcnPublicApiHost = raw.aciCnRpcnPublicApiHost.trim();
    }
    if (typeof raw.aciCnRpcnPublicApiPort === 'number' && Number.isFinite(raw.aciCnRpcnPublicApiPort)) {
        out.aciCnRpcnPublicApiPort = Math.max(1, Math.floor(raw.aciCnRpcnPublicApiPort));
    }
    if (typeof raw.allowPrivateMessages === 'boolean') {
        out.allowPrivateMessages = raw.allowPrivateMessages;
    }

    out.adminList = normalizeIdList(raw.adminList);
    out.allowGroupList = normalizeIdList(raw.allowGroupList);

    return out;
}

class PluginState {
    private _ctx: NapCatPluginContext | null = null;

    config: PluginConfig = { ...DEFAULT_CONFIG };
    startTime = 0;
    selfId = '';
    timers: Map<string, ReturnType<typeof setInterval>> = new Map();
    stats = {
        processed: 0,
        todayProcessed: 0,
        lastUpdateDay: new Date().toDateString(),
    };

    get ctx(): NapCatPluginContext {
        if (!this._ctx) throw new Error('PluginState has not been initialized');
        return this._ctx;
    }

    get logger(): PluginLogger {
        return this.ctx.logger;
    }

    init(ctx: NapCatPluginContext): void {
        this._ctx = ctx;
        this.startTime = Date.now();
        this.ensureDataDir();
        this.loadConfig();
        void this.fetchSelfId();
    }

    private async fetchSelfId(): Promise<void> {
        try {
            const res = await this.ctx.actions.call<{ user_id?: number | string }>(
                'get_login_info',
                {},
                this.ctx.adapterName,
                this.ctx.pluginManager.config
            );
            if (res?.user_id !== undefined) {
                this.selfId = String(res.user_id);
                this.logger.debug(`Bot self id: ${this.selfId}`);
            }
        } catch (error) {
            this.logger.warn('Failed to fetch bot self id', error);
        }
    }

    cleanup(): void {
        for (const [jobId, timer] of this.timers) {
            clearInterval(timer);
            this.logger.debug(`Clean timer: ${jobId}`);
        }
        this.timers.clear();
        this.saveConfig();
        this._ctx = null;
    }

    private ensureDataDir(): void {
        if (!fs.existsSync(this.ctx.dataPath)) {
            fs.mkdirSync(this.ctx.dataPath, { recursive: true });
        }
    }

    getDataFilePath(filename: string): string {
        return path.join(this.ctx.dataPath, filename);
    }

    loadDataFile<T>(filename: string, defaultValue: T): T {
        const filePath = this.getDataFilePath(filename);
        try {
            if (fs.existsSync(filePath)) {
                return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
            }
        } catch (error) {
            this.logger.warn(`Failed to read data file: ${filename}`, error);
        }
        return defaultValue;
    }

    saveDataFile<T>(filename: string, data: T): void {
        const filePath = this.getDataFilePath(filename);
        try {
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
        } catch (error) {
            this.logger.error(`Failed to save data file: ${filename}`, error);
        }
    }

    loadConfig(): void {
        const configPath = this.ctx.configPath;
        try {
            if (configPath && fs.existsSync(configPath)) {
                const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Record<string, unknown>;
                this.config = sanitizeConfig(raw);
                if (isObject(raw.stats)) {
                    Object.assign(this.stats, raw.stats);
                }
                this.logger.debug('Config loaded');
            } else {
                this.config = { ...DEFAULT_CONFIG };
                this.saveConfig();
                this.logger.debug('Config not found, created default config');
            }
        } catch (error) {
            this.logger.error('Failed to load config, using defaults', error);
            this.config = { ...DEFAULT_CONFIG };
        }
    }

    saveConfig(): void {
        if (!this._ctx) return;
        try {
            const configDir = path.dirname(this._ctx.configPath);
            if (!fs.existsSync(configDir)) {
                fs.mkdirSync(configDir, { recursive: true });
            }
            fs.writeFileSync(
                this._ctx.configPath,
                JSON.stringify({ ...this.config, stats: this.stats }, null, 2),
                'utf-8'
            );
        } catch (error) {
            this._ctx.logger.error('Failed to save config', error);
        }
    }

    updateConfig(partial: Partial<PluginConfig>): void {
        this.config = sanitizeConfig({ ...this.config, ...partial });
        this.saveConfig();
    }

    replaceConfig(config: PluginConfig): void {
        this.config = sanitizeConfig(config);
        this.saveConfig();
    }

    updateGroupConfig(groupId: string, config: Partial<GroupConfig>): void {
        const next = new Set(this.config.allowGroupList);
        if (config.enabled) {
            next.add(groupId);
        } else {
            next.delete(groupId);
        }
        this.config.allowGroupList = Array.from(next);
        this.saveConfig();
    }

    isGroupEnabled(groupId: string): boolean {
        return this.config.allowGroupList.includes(groupId);
    }

    isAdmin(userId: number | string | undefined): boolean {
        if (userId === undefined || userId === null) return false;
        return this.config.adminList.includes(String(userId));
    }

    incrementProcessed(): void {
        const today = new Date().toDateString();
        if (this.stats.lastUpdateDay !== today) {
            this.stats.todayProcessed = 0;
            this.stats.lastUpdateDay = today;
        }
        this.stats.todayProcessed++;
        this.stats.processed++;
    }

    getUptime(): number {
        return Date.now() - this.startTime;
    }

    getUptimeFormatted(): string {
        const totalSeconds = Math.floor(this.getUptime() / 1000);
        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        if (days > 0) return `${days}天 ${hours}小时`;
        if (hours > 0) return `${hours}小时 ${minutes}分钟`;
        if (minutes > 0) return `${minutes}分钟 ${seconds}秒`;
        return `${seconds}秒`;
    }
}

export const pluginState = new PluginState();
