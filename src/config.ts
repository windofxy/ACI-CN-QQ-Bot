import type { NapCatPluginContext, PluginConfigSchema } from './compat/napcat-plugin-types';
import type { PluginConfig } from './types';

export const DEFAULT_CONFIG: PluginConfig = {
    enabled: true,
    debug: false,
    commandPrefix: '.',
    cooldownSeconds: 0,
    aciCnRpcnPublicApiHost: '127.0.0.1',
    aciCnRpcnPublicApiPort: 11111,
    allowPrivateMessages: false,
    adminList: [],
    allowGroupList: [],
};

export function buildConfigSchema(ctx: NapCatPluginContext): PluginConfigSchema {
    return ctx.NapCatConfig.combine(
        ctx.NapCatConfig.html(`
            <div style="padding: 16px; background: #FB7299; border-radius: 12px; margin-bottom: 20px; color: white;">
                <h3 style="margin: 0 0 6px 0; font-size: 18px; font-weight: 600;">ACI-CN QQ Bot</h3>
                <p style="margin: 0; font-size: 13px; opacity: 0.85;">ACI-CN QQ Bot 的基础配置面板</p>
            </div>
        `),
        ctx.NapCatConfig.boolean('enabled', '启用插件', true, '是否启用机器人功能'),
        ctx.NapCatConfig.boolean('debug', '调试模式', false, '启用后输出更详细的日志'),
        ctx.NapCatConfig.text('commandPrefix', '命令前缀', '.', '默认使用 . 作为命令前缀'),
        ctx.NapCatConfig.number('cooldownSeconds', '冷却时间（秒）', 0, '同一命令冷却时间，0 表示不限制'),
        ctx.NapCatConfig.text(
            'aciCnRpcnPublicApiHost',
            'ACI-CN-RPCN-Public-API 地址',
            '127.0.0.1',
            '填写主机名或 IP 地址'
        ),
        ctx.NapCatConfig.number(
            'aciCnRpcnPublicApiPort',
            'ACI-CN-RPCN-Public-API 端口',
            11111,
            '填写 WebSocket 端口'
        ),
        ctx.NapCatConfig.boolean(
            'allowPrivateMessages',
            '允许私聊',
            false,
            '关闭后仅管理员可通过私聊向机器人发送命令'
        ),
        ctx.NapCatConfig.text(
            'adminList',
            '管理员列表',
            '',
            '使用逗号或换行分隔 User ID'
        ),
        ctx.NapCatConfig.text(
            'allowGroupList',
            '允许群聊列表',
            '',
            '使用逗号或换行分隔 Group ID'
        )
    );
}
