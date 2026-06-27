export interface OB11Message {
    post_type: string;
    message_type: 'group' | 'private' | string;
    group_id?: number | string;
    user_id?: number | string;
    raw_message?: string;
    sender?: Record<string, unknown>;
}

export interface OB11PostSendMsg {
    message: string | Array<{ type: string; data: Record<string, unknown> }>;
    message_type: 'group' | 'private' | string;
    group_id?: string;
    user_id?: string;
}
