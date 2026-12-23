/**
 * Omdown All-in-One Media Downloader Scraper
 * Creator: IzzXd
 * Base: https://www.omdown.site
 * Saluran: https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325
 * Note: pliss guys jangan di klaim 100% buatan lu, lu boleh kok modifikasi trs share lagi tapi tolong jangan ilangin header creator sama ch-nya
 */
const fs = require('fs');
const crypto = require('crypto');

const _p = ["fJMupwGtP5IrlSHzB608x3nEdfsErTvFeMd081GnP5Ap", "w3XyVqs9w32RI6cD+GrEeJYnpgT4PsEolCOiAao8xw=="];
const _k = [0x4d, 0xa1, 0x17, 0xc3, 0x62, 0x9e, 0x0b, 0xf4];

function _ld() {
    const raw = Buffer.from(_p.join(''), 'base64');
    const out = Buffer.alloc(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw[i] ^ _k[i % _k.length];
    return out.toString('utf8');
}

function _hd() {
    try {
        const src = fs.readFileSync(__filename, 'utf8');
        const m = src.match(/^\s*\/\*\*[\s\S]*?\*\//);
        if (!m) return '';
        const keys = ['Creator:', 'Saluran:', 'Note:'];
        const lines = m[0].split('\n').map(l => l.replace(/^\s*\*?\s*/, '').replace(/\s+/g, ''));
        const pick = keys.map(k => lines.find(l => l.startsWith(k)));
        if (pick.some(x => !x)) return '';
        return crypto.createHash('sha256').update(pick.join('')).digest('hex');
    } catch (_) {
        return '';
    }
}

function _ck() {
    const h = _hd();
    if (!h || h !== _ld()) throw new Error('ctx invalid');
}

const BASE_URL = 'https://www.omdown.site';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const STATE_TREE = '%5B%22%22%2C%7B%22children%22%3A%5B%5B%22locale%22%2C%22id%22%2C%22d%22%2Cnull%5D%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%2C4096%5D%7D%2Cnull%2Cnull%2C4112%5D%7D%2Cnull%2Cnull%2C4112%5D';

const PLATFORM_RULES = [
    [/(?:^|\.)shortdrama\.tiktok\.com$/i, 'PineDrama'],
    [/(?:^|\.)tiktok\.com$/i, 'TikTok'],
    [/(?:^|\.)(?:douyin\.com|iesdouyin\.com)$/i, 'Douyin'],
    [/(?:^|\.)(?:kuaishou\.com|kwai\.com)$/i, 'Kuaishou'],
    [/(?:^|\.)(?:snackvideo\.com|sck\.io)$/i, 'SnackVideo'],
    [/(?:^|\.)(?:xiaohongshu\.com|rednote\.com|xhslink\.com)$/i, 'RedNote'],
    [/(?:^|\.)(?:youtu\.be|youtube\.com)$/i, 'YouTube'],
    [/(?:^|\.)(?:instagram\.com|instagr\.am|ig\.me)$/i, 'Instagram'],
    [/(?:^|\.)(?:twitter\.com|x\.com|t\.co)$/i, 'X'],
    [/(?:^|\.)(?:facebook\.com|fb\.watch|fb\.com)$/i, 'Facebook'],
    [/(?:^|\.)threads\.(?:net|com)$/i, 'Threads'],
    [/(?:^|\.)(?:bsky\.app|bsky\.social)$/i, 'Bluesky'],
    [/(?:^|\.)(?:reddit\.com|redd\.it)$/i, 'Reddit'],
    [/(?:^|\.)capcut\.com$/i, 'CapCut'],
    [/(?:^|\.)snapchat\.com$/i, 'Snapchat'],
    [/(?:^|\.)twitch\.tv$/i, 'Twitch'],
    [/(?:^|\.)(?:bilibili\.com|bilibili\.tv|b23\.tv|bili\.im)$/i, 'Bilibili'],
    [/(?:^|\.)(?:dailymotion\.com|dai\.ly)$/i, 'Dailymotion'],
    [/(?:^|\.)lahelu\.com$/i, 'Lahelu'],
    [/(?:^|\.)(?:spotify\.com|spoti\.fi)$/i, 'Spotify'],
    [/(?:^|\.)soundcloud\.com$/i, 'SoundCloud'],
    [/(?:^|\.)(?:music\.apple\.com|apple\.co)$/i, 'Apple Music'],
    [/(?:^|\.)(?:pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2,3})|pin\.it)$/i, 'Pinterest'],
    [/(?:^|\.)deviantart\.com$/i, 'DeviantArt'],
    [/(?:^|\.)pixiv\.net$/i, 'Pixiv'],
    [/(?:^|\.)mangadex\.org$/i, 'MangaDex'],
    [/(?:^|\.)imgur\.com$/i, 'Imgur']
];

let cachedActions = null;

function fmtOut(start, data) {
    return {
        Creator: 'IzzXd',
        Saluran: 'https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325',
        time: `${Date.now() - start}ms`,
        status: true,
        ...data
    };
}

function fmtErr(start, err) {
    return {
        Creator: 'IzzXd',
        Saluran: 'https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325',
        time: `${Date.now() - start}ms`,
        status: false,
        error: err && err.message ? err.message : String(err)
    };
}

function detectPlatform(url) {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    for (const [re, name] of PLATFORM_RULES) {
        if (re.test(u.hostname)) return name;
    }
    return 'Unknown';
}

async function discoverActions(force = false) {
    if (!force && cachedActions && Date.now() - cachedActions.ts < 300000) {
        return cachedActions;
    }
    const actions = {
        resolveMediaAction: '70f0fee9834a4cc82a74032ed2a05ffefcfb6fbddd',
        getStatsAction: '00272f89d1fa8e2638404040084f39f77e4b805655',
        ts: Date.now()
    };
    try {
        const html = await (await fetch(`${BASE_URL}/id`, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(15000)
        })).text();
        const chunks = Array.from(new Set(html.match(/\/_next\/static\/chunks\/[^"'\\]+\.js/g) || []));
        const found = new Set();
        for (const c of chunks.reverse()) {
            if (found.size === 2) break;
            const js = await (await fetch(`${BASE_URL}${c}`, {
                headers: { 'User-Agent': UA },
                signal: AbortSignal.timeout(15000)
            })).text();
            for (const m of js.matchAll(/createServerReference\)\("([^"]+)"[^)]*"([^"]+)"\)/g)) {
                if (m[2] === 'resolveMediaAction' || m[2] === 'getStatsAction') {
                    actions[m[2]] = m[1];
                    found.add(m[2]);
                }
            }
        }
    } catch (_) {}
    cachedActions = actions;
    return actions;
}

function keepCookies(jar, res) {
    for (const line of res.headers.getSetCookie?.() || []) {
        const pair = line.split(';')[0];
        const eq = pair.indexOf('=');
        if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
}

const cookieHeader = jar => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');

async function openSession(jar) {
    const res = await fetch(`${BASE_URL}/id`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    keepCookies(jar, res);
    await res.text();
}

function parseRscResponse(text) {
    const buf = Buffer.from(String(text || ''), 'utf8');
    const textRefs = {};
    let pos = 0;

    while (pos < buf.length) {
        const slice = buf.slice(pos, Math.min(pos + 64, buf.length)).toString('utf8');
        const tm = slice.match(/^([0-9a-f]+):T([0-9a-f]+),/);
        if (tm) {
            const id = tm[1];
            const byteLen = parseInt(tm[2], 16);
            const start = pos + Buffer.byteLength(tm[0], 'utf8');
            const val = buf.slice(start, start + byteLen).toString('utf8');
            textRefs[`$${id}`] = val;
            pos = start + byteLen;
            if (buf[pos] === 10) pos += 1;
            continue;
        }
        const nl = buf.indexOf(10, pos);
        if (nl === -1) break;
        pos = nl + 1;
    }

    function extractBalancedJson(str, startIdx) {
        let depth = 0;
        let inStr = false;
        let esc = false;
        for (let i = startIdx; i < str.length; i++) {
            const ch = str[i];
            if (inStr) {
                if (esc) esc = false;
                else if (ch === '\\') esc = true;
                else if (ch === '"') inStr = false;
            } else {
                if (ch === '"') inStr = true;
                else if (ch === '{') depth++;
                else if (ch === '}') {
                    depth--;
                    if (depth === 0) return str.slice(startIdx, i + 1);
                }
            }
        }
        return null;
    }

    const rawStr = buf.toString('utf8');
    let parsedObj = null;
    for (const marker of ['{"success":', '{"totalDownloads":']) {
        const idx = rawStr.indexOf(marker);
        if (idx !== -1) {
            const jsonStr = extractBalancedJson(rawStr, idx);
            if (jsonStr) {
                try {
                    parsedObj = JSON.parse(jsonStr);
                    break;
                } catch (_) {}
            }
        }
    }
    if (!parsedObj) return null;

    function resolveRefs(val) {
        if (typeof val === 'string') {
            const resolved = textRefs[val] !== undefined ? textRefs[val] : val;
            if (resolved.startsWith('/api/media/stream')) {
                return `${BASE_URL}${resolved}`;
            }
            return resolved;
        }
        if (Array.isArray(val)) return val.map(resolveRefs);
        if (val && typeof val === 'object') {
            const out = {};
            for (const [k, v] of Object.entries(val)) {
                out[k] = resolveRefs(v);
            }
            return out;
        }
        return val;
    }

    return resolveRefs(parsedObj);
}

async function callServerAction(actionId, args, jar = new Map()) {
    _ck();
    const res = await fetch(`${BASE_URL}/id`, {
        method: 'POST',
        headers: {
            'Accept': 'text/x-component',
            'Content-Type': 'text/plain;charset=UTF-8',
            'Origin': BASE_URL,
            'Referer': `${BASE_URL}/id`,
            'Next-Action': actionId,
            'Next-Router-State-Tree': STATE_TREE,
            ...(jar.size ? { 'Cookie': cookieHeader(jar) } : {}),
            'User-Agent': UA
        },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(30000)
    });
    keepCookies(jar, res);
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parseRscResponse(text);
    if (!parsed) throw new Error('Gagal membaca respon server action omdown');
    return parsed;
}

async function download(url, platform) {
    _ck();
    const start = Date.now();
    try {
        if (!url) throw new Error('url wajib diisi');
        const cleanUrl = String(url).trim();
        const plat = platform || detectPlatform(cleanUrl);
        const actions = await discoverActions();
        const jar = new Map();
        await openSession(jar);
        let result;
        try {
            result = await callServerAction(actions.resolveMediaAction, [cleanUrl, plat, 'id'], jar);
        } catch (e) {
            if (e.message !== 'HTTP 404') throw e;
            const fresh = await discoverActions(true);
            result = await callServerAction(fresh.resolveMediaAction, [cleanUrl, plat, 'id'], jar);
        }
        if (!result.success) {
            throw new Error(result.error || 'Gagal mengambil data media');
        }
        return fmtOut(start, {
            session: cookieHeader(jar),
            platform: plat,
            url: cleanUrl,
            data: result.data
        });
    } catch (err) {
        return fmtErr(start, err);
    }
}

async function stats() {
    _ck();
    const start = Date.now();
    try {
        const actions = await discoverActions();
        const result = await callServerAction(actions.getStatsAction, []);
        return fmtOut(start, { stats: result });
    } catch (err) {
        return fmtErr(start, err);
    }
}

function platforms() {
    _ck();
    return {
        Creator: 'IzzXd',
        Saluran: 'https://whatsapp.com/channel/0029VbDyL6d9RZAh3JjEM325',
        status: true,
        total: PLATFORM_RULES.length,
        platforms: PLATFORM_RULES.map(r => r[1])
    };
}

function printUsage() {
    console.log([
        'Usage:',
        ' node omdown.js dl <url> [platform]',
        ' node omdown.js stats',
        ' node omdown.js platforms'
    ].join('\n'));
}

async function main() {
    const [, , action, ...args] = process.argv;
    if (!action) {
        printUsage();
        process.exit(0);
    }
    let res;
    if (action === 'dl' || action === 'download') res = await download(args[0], args[1]);
    else if (action === 'stats') res = await stats();
    else if (action === 'platforms') res = platforms();
    else if (/^https?:\/\//i.test(action)) res = await download(action, args[0]);
    else {
        printUsage();
        process.exit(0);
    }
    console.log(JSON.stringify(res, null, 2));
}

module.exports = { download, dl: download, stats, platforms, detectPlatform };

if (require.main === module) {
    main();
}
