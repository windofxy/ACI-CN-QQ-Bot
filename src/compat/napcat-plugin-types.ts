import type { OB11Message } from './napcat-onebot';

export interface PluginConfigOption {
    label: string;
    value: string | number;
}

export interface PluginConfigItem {
    key: string;
    type: 'string' | 'number' | 'boolean' | 'select' | 'multi-select' | 'html' | 'text';
    label: string;
    description?: string;
    default?: unknown;
    options?: PluginConfigOption[];
    placeholder?: string;
    reactive?: boolean;
    hidden?: boolean;
}

export type PluginConfigSchema = PluginConfigItem[];

export interface PluginHttpRequest {
    path: string;
    method: string;
    query: Record<string, string | string[] | undefined>;
    body: unknown;
    headers: Record<string, string | string[] | undefined>;
    params: Record<string, string>;
    raw: unknown;
}

export interface PluginHttpResponse {
    status(code: number): PluginHttpResponse;
    json(data: unknown): void;
    send(data: string | Buffer): void;
}

export interface PluginLogger {
    info(message?: unknown, ...args: unknown[]): void;
    warn(message?: unknown, ...args: unknown[]): void;
    error(message?: unknown, ...args: unknown[]): void;
    debug(message?: unknown, ...args: unknown[]): void;
}

export interface PluginPageOptions {
    path: string;
    title: string;
    htmlFile: string;
    description?: string;
}

export interface PluginRouter {
    static(urlPath: string, dir: string): void;
    page(options: PluginPageOptions): void;
    getNoAuth(path: string, handler: (req: PluginHttpRequest, res: PluginHttpResponse) => void): void;
    postNoAuth(
        path: string,
        handler: (req: PluginHttpRequest, res: PluginHttpResponse) => void | Promise<void>
    ): void;
}

export interface PluginActions {
    call<TResult = unknown, TParams = unknown>(
        action: string,
        params: TParams,
        adapterName: string,
        pluginConfig: unknown
    ): Promise<TResult>;
}

export interface PluginConfigBuilder {
    text(
        key: string,
        label: string,
        defaultValue?: string,
        description?: string,
        reactive?: boolean
    ): PluginConfigItem;
    number(
        key: string,
        label: string,
        defaultValue?: number,
        description?: string,
        reactive?: boolean
    ): PluginConfigItem;
    boolean(
        key: string,
        label: string,
        defaultValue?: boolean,
        description?: string,
        reactive?: boolean
    ): PluginConfigItem;
    select(
        key: string,
        label: string,
        options: PluginConfigOption[],
        defaultValue?: string | number,
        description?: string,
        reactive?: boolean
    ): PluginConfigItem;
    multiSelect(
        key: string,
        label: string,
        options: PluginConfigOption[],
        defaultValue?: Array<string | number>,
        description?: string,
        reactive?: boolean
    ): PluginConfigItem;
    html(content: string): PluginConfigItem;
    plainText(content: string): PluginConfigItem;
    combine(...items: PluginConfigItem[]): PluginConfigSchema;
}

export interface NapCatPluginContext {
    logger: PluginLogger;
    router: PluginRouter;
    actions: PluginActions;
    adapterName: string;
    pluginManager: {
        config: unknown;
    };
    pluginName: string;
    dataPath: string;
    configPath: string;
    NapCatConfig: PluginConfigBuilder;
}

export interface PluginModule {
    plugin_init?: (ctx: NapCatPluginContext) => Promise<void> | void;
    plugin_onmessage?: (ctx: NapCatPluginContext, event: OB11Message) => Promise<void> | void;
    plugin_onevent?: (ctx: NapCatPluginContext, event: Record<string, unknown>) => Promise<void> | void;
    plugin_cleanup?: (ctx: NapCatPluginContext) => Promise<void> | void;
    plugin_get_config?: (ctx: NapCatPluginContext) => Promise<unknown> | unknown;
    plugin_set_config?: (ctx: NapCatPluginContext, config: unknown) => Promise<void> | void;
    plugin_on_config_change?: (
        ctx: NapCatPluginContext,
        ui: unknown,
        key: string,
        value: unknown,
        currentConfig: unknown
    ) => Promise<void> | void;
}
