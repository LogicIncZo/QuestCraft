#!/usr/bin/env node
import { pathToFileURL } from 'node:url';

export const DEFAULT_PRODUCTION_URL = 'https://questcraft-srikanthlogics-projects.vercel.app';

export async function verifyProduction({
    baseUrl = DEFAULT_PRODUCTION_URL,
    token = '',
    fetchImpl = fetch,
    timeoutMs = 15_000,
} = {}) {
    const base = String(baseUrl || DEFAULT_PRODUCTION_URL).replace(/\/+$/, '');
    const headers = {
        'Content-Type': 'application/json',
        Origin: base,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const post = async (action) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetchImpl(`${base}/api/generate`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ action, payload: undefined }),
                signal: controller.signal,
            });
            const text = await res.text();
            if (!res.ok) {
                throw new Error(`${action} returned HTTP ${res.status}: ${text.slice(0, 200)}`);
            }
            return { res, text };
        } finally {
            clearTimeout(timer);
        }
    };

    const status = await post('gatewayStatus');
    let data;
    try {
        data = JSON.parse(status.text);
    } catch {
        throw new Error('gatewayStatus returned non-JSON');
    }
    if (!data || typeof data.providers !== 'object' || !Array.isArray(data.chain)) {
        throw new Error('gatewayStatus missing providers/chain');
    }
    if (!data.providers.openrouter && !data.providers.nim) {
        throw new Error('gatewayStatus: no community gateway provider key configured');
    }

    const connection = await post('testConnection');
    if (!connection.text.includes('Connection successful')) {
        throw new Error(`testConnection unexpected body: ${String(connection.text).slice(0, 120)}`);
    }

    return {
        baseUrl: base,
        providers: data.providers,
        chainHealthy: data.chain.filter((c) => c && c.status === 'healthy').length,
        chainTotal: data.chain.length,
        allModelsCooling: !!data.allModelsCooling,
        release: data.release || null,
        requestId:
            status.res.headers?.get?.('x-request-id') ||
            connection.res.headers?.get?.('x-request-id') ||
            null,
    };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const baseUrl = process.argv[2] || process.env.PRODUCTION_URL || DEFAULT_PRODUCTION_URL;
    const token = process.env.OPS_TOKEN || '';
    verifyProduction({ baseUrl, token })
        .then((result) => {
            console.log(JSON.stringify(result, null, 2));
        })
        .catch((error) => {
            console.error(`Production smoke check failed: ${error?.message || error}`);
            process.exit(1);
        });
}
