import { useState, useEffect, useCallback } from 'react'
import { noAuthFetch } from '../utils/api'
import { showToast } from '../hooks/useToast'
import type { PluginConfig } from '../types'
import { IconTerminal } from '../components/icons'

function stringifyIdList(list: string[]): string {
    return list.join('\n')
}

function parseIdList(value: string): string[] {
    return Array.from(new Set(
        value
            .split(/[\n,]/)
            .map((item) => item.trim())
            .filter(Boolean)
    ))
}

export default function ConfigPage() {
    const [config, setConfig] = useState<PluginConfig | null>(null)
    const [saving, setSaving] = useState(false)

    const fetchConfig = useCallback(async () => {
        try {
            const res = await noAuthFetch<PluginConfig>('/config')
            if (res.code === 0 && res.data) setConfig(res.data)
        } catch {
            showToast('获取配置失败', 'error')
        }
    }, [])

    useEffect(() => { void fetchConfig() }, [fetchConfig])

    const saveConfig = useCallback(async (nextConfig: PluginConfig) => {
        setSaving(true)
        try {
            await noAuthFetch('/config', {
                method: 'POST',
                body: JSON.stringify(nextConfig),
            })
            setConfig(nextConfig)
            showToast('配置已保存', 'success')
        } catch {
            showToast('保存失败', 'error')
        } finally {
            setSaving(false)
        }
    }, [])

    const updateField = <K extends keyof PluginConfig>(key: K, value: PluginConfig[K]) => {
        if (!config) return
        const nextConfig = { ...config, [key]: value }
        setConfig(nextConfig)
        void saveConfig(nextConfig)
    }

    if (!config) {
        return (
            <div className="flex items-center justify-center h-64 empty-state">
                <div className="flex flex-col items-center gap-3">
                    <div className="loading-spinner text-primary" />
                    <div className="text-gray-400 text-sm">加载配置中...</div>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6 stagger-children">
            <div className="card p-5 hover-lift">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-5">
                    <IconTerminal size={16} className="text-gray-400" />
                    基础配置
                </h3>
                <div className="space-y-5">
                    <ToggleRow
                        label="启用插件"
                        desc="关闭后机器人不会响应任何命令"
                        checked={config.enabled}
                        onChange={(value) => updateField('enabled', value)}
                    />
                    <ToggleRow
                        label="调试模式"
                        desc="启用后输出更详细的日志"
                        checked={config.debug}
                        onChange={(value) => updateField('debug', value)}
                    />
                    <ToggleRow
                        label="允许私聊"
                        desc="关闭后只有管理员可以通过私聊发送命令"
                        checked={config.allowPrivateMessages}
                        onChange={(value) => updateField('allowPrivateMessages', value)}
                    />
                    <InputRow
                        label="命令前缀"
                        desc="默认使用 . 作为命令前缀"
                        value={config.commandPrefix}
                        onChange={(value) => updateField('commandPrefix', value || '.')}
                    />
                    <InputRow
                        label="冷却时间（秒）"
                        desc="群聊同一命令的冷却时间，0 表示不限制"
                        value={String(config.cooldownSeconds)}
                        type="number"
                        onChange={(value) => updateField('cooldownSeconds', Math.max(0, Number(value) || 0))}
                    />
                    <InputRow
                        label="ACI-CN-RPCN-Public-API 地址"
                        desc="例如 127.0.0.1 或 localhost"
                        value={config.aciCnRpcnPublicApiHost}
                        onChange={(value) => updateField('aciCnRpcnPublicApiHost', value.trim())}
                    />
                    <InputRow
                        label="ACI-CN-RPCN-Public-API 端口"
                        desc="例如 11111"
                        value={String(config.aciCnRpcnPublicApiPort)}
                        type="number"
                        onChange={(value) => updateField('aciCnRpcnPublicApiPort', Math.max(1, Number(value) || 11111))}
                    />
                    <TextareaRow
                        label="管理员列表"
                        desc="每行一个 User ID，也支持逗号分隔"
                        value={stringifyIdList(config.adminList)}
                        onChange={(value) => updateField('adminList', parseIdList(value))}
                    />
                    <TextareaRow
                        label="允许群聊列表"
                        desc="每行一个 Group ID，也支持逗号分隔"
                        value={stringifyIdList(config.allowGroupList)}
                        onChange={(value) => updateField('allowGroupList', parseIdList(value))}
                    />
                </div>
            </div>

            {saving && (
                <div className="saving-indicator fixed bottom-4 right-4 bg-primary text-white text-xs px-3 py-2 rounded-lg shadow-lg flex items-center gap-2">
                    <div className="loading-spinner !w-3 !h-3 !border-[1.5px]" />
                    保存中...
                </div>
            )}
        </div>
    )
}

function ToggleRow({ label, desc, checked, onChange }: {
    label: string
    desc: string
    checked: boolean
    onChange: (value: boolean) => void
}) {
    return (
        <div className="flex items-center justify-between">
            <div>
                <div className="text-sm font-medium text-gray-800 dark:text-gray-200">{label}</div>
                <div className="text-xs text-gray-400 mt-0.5">{desc}</div>
            </div>
            <label className="toggle">
                <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
                <div className="slider" />
            </label>
        </div>
    )
}

function InputRow({ label, desc, value, type = 'text', onChange }: {
    label: string
    desc: string
    value: string
    type?: string
    onChange: (value: string) => void
}) {
    const [local, setLocal] = useState(value)
    useEffect(() => { setLocal(value) }, [value])

    const commit = () => {
        if (local !== value) onChange(local)
    }

    return (
        <div>
            <div className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">{label}</div>
            <div className="text-xs text-gray-400 mb-2">{desc}</div>
            <input
                className="input-field"
                type={type}
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === 'Enter' && commit()}
            />
        </div>
    )
}

function TextareaRow({ label, desc, value, onChange }: {
    label: string
    desc: string
    value: string
    onChange: (value: string) => void
}) {
    const [local, setLocal] = useState(value)
    useEffect(() => { setLocal(value) }, [value])

    const commit = () => {
        if (local !== value) onChange(local)
    }

    return (
        <div>
            <div className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">{label}</div>
            <div className="text-xs text-gray-400 mb-2">{desc}</div>
            <textarea
                className="input-field min-h-28 resize-y"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                onBlur={commit}
            />
        </div>
    )
}
