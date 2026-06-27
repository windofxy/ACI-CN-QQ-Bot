import type { NapCatPluginContext } from '../compat/napcat-plugin-types';
import { pluginState } from '../core/state';
import type { PluginConfig } from '../types';

interface GroupListItem {
    group_id: number;
    group_name: string;
    member_count: number;
    max_member_count: number;
}

export function registerApiRoutes(ctx: NapCatPluginContext): void {
    const router = ctx.router;

    router.getNoAuth('/status', (_req, res) => {
        res.json({
            code: 0,
            data: {
                pluginName: ctx.pluginName,
                uptime: pluginState.getUptime(),
                uptimeFormatted: pluginState.getUptimeFormatted(),
                config: pluginState.config,
                stats: pluginState.stats,
            },
        });
    });

    router.getNoAuth('/config', (_req, res) => {
        res.json({ code: 0, data: pluginState.config });
    });

    router.postNoAuth('/config', async (req, res) => {
        try {
            const body = req.body as Partial<PluginConfig> | undefined;
            if (!body) {
                return res.status(400).json({ code: -1, message: '请求体不能为空' });
            }

            pluginState.updateConfig(body);
            ctx.logger.info('配置已更新');
            res.json({ code: 0, message: 'ok' });
        } catch (error) {
            ctx.logger.error('保存配置失败', error);
            res.status(500).json({ code: -1, message: String(error) });
        }
    });

    router.getNoAuth('/groups', async (_req, res) => {
        try {
            const groups = await ctx.actions.call<GroupListItem[]>(
                'get_group_list',
                {},
                ctx.adapterName,
                ctx.pluginManager.config
            );

            const result = (groups || []).map((group) => ({
                ...group,
                enabled: pluginState.isGroupEnabled(String(group.group_id)),
            }));

            res.json({ code: 0, data: result });
        } catch (error) {
            ctx.logger.error('获取群列表失败', error);
            res.status(500).json({ code: -1, message: String(error) });
        }
    });

    router.postNoAuth('/groups/:id/config', async (req, res) => {
        try {
            const groupId = req.params?.id;
            if (!groupId) {
                return res.status(400).json({ code: -1, message: '缺少群 ID' });
            }

            const body = req.body as { enabled?: boolean } | undefined;
            pluginState.updateGroupConfig(groupId, { enabled: body?.enabled === true });
            res.json({ code: 0, message: 'ok' });
        } catch (error) {
            ctx.logger.error('更新群配置失败', error);
            res.status(500).json({ code: -1, message: String(error) });
        }
    });

    router.postNoAuth('/groups/bulk-config', async (req, res) => {
        try {
            const body = req.body as { enabled?: boolean; groupIds?: Array<number | string> } | undefined;
            if (!body || typeof body.enabled !== 'boolean' || !Array.isArray(body.groupIds)) {
                return res.status(400).json({ code: -1, message: '参数错误' });
            }

            for (const groupId of body.groupIds) {
                pluginState.updateGroupConfig(String(groupId), { enabled: body.enabled });
            }

            res.json({ code: 0, message: 'ok' });
        } catch (error) {
            ctx.logger.error('批量更新群配置失败', error);
            res.status(500).json({ code: -1, message: String(error) });
        }
    });
}
