import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {AsyncLocalStorage} from 'node:async_hooks';
import {Agent,fetch as ufetch} from 'undici';
import omdown from '../lib/omdown.cjs';

// Satu koneksi per unduhan, supaya Omdown melihat IP yang sama saat resolve dan saat ambil file.
const sticky = new AsyncLocalStorage();
const baseFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => {
  const agent = sticky.getStore();
  return agent && String(url).startsWith('https://www.omdown.site') ? ufetch(url, {...opts, dispatcher: agent}) : baseFetch(url, opts);
};
import {ensure,method,currentUser} from '../lib/_lib.js';

export const config = { maxDuration: 60 };

const STREAM = 'https://www.omdown.site/api/media/stream';
const pick = p => omdown.platforms().platforms.includes(p) ? p : undefined;

// Link stream Omdown terkunci ke IP peminta: resolve ulang lalu ambil filenya dalam satu proses.
async function proxy(req,res){
  const {src,platform,path} = req.query;
  if(!/^https?:\/\/\S+$/i.test(src || '')) return res.status(400).json({error:'Link tidak valid.'});
  let up, why = '';
  for(let n = 0; n < 3; n++){
    const agent = new Agent({connections:1, pipelining:1, keepAliveTimeout:30000});
    const r = await sticky.run(agent, () => omdown.download(src, pick(platform)));
    if(!r.status) return res.status(502).json({error:r.error || 'Gagal mengambil media.'});
    const media = String(path || '').split('.').reduce((v,k) => v && Object.hasOwn(v,k) ? v[k] : undefined, r.data);
    if(typeof media !== 'string' || !media.startsWith(STREAM)) return res.status(404).json({error:'Media tidak ditemukan, ambil ulang linknya.'});
    up = await sticky.run(agent, () => fetch(media,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',Referer:'https://www.omdown.site/id'}}));
    if(up.ok && up.body) break;
    why = up.status + ' ' + (await up.text().catch(() => '')).slice(0,160);
    up = null;
  }
  if(!up) return res.status(502).json({error:'Server media menolak: ' + why});
  const type = up.headers.get('content-type') || 'application/octet-stream';
  const ext = ({'video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/mp4':'m4a','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[type.split(';')[0]] || 'bin';
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="VannaelAIO-${Date.now()}.${ext}"`);
  res.setHeader('Cache-Control','no-store');
  const len = up.headers.get('content-length');
  if(len) res.setHeader('Content-Length', len);
  await pipeline(Readable.fromWeb(up.body), res);
}

export default async function handler(req,res){
  if(!method(req,res,['GET','POST']) || !await ensure(req,res)) return;
  if(!await currentUser(req)) return res.status(401).json({error:'Silakan login terlebih dahulu.'});
  try{
    if(req.method === 'GET' && req.query?.src) return await proxy(req,res);
    if(req.method === 'GET'){
      const s = await omdown.stats();
      return res.json({stats: s.status ? s.stats : null});
    }
    const url = String(req.body?.url || '').trim();
    if(!/^https?:\/\/\S+$/i.test(url) || url.length > 2000) return res.status(400).json({error:'Link tidak valid.'});
    const platform = String(req.body?.platform || '');
    const picked = pick(platform);
    const r = await omdown.download(url, picked);
    if(!r.status) return res.status(502).json({error:r.error || 'Gagal mengambil media.'});
    return res.json({platform:r.platform,time:r.time,data:r.data});
  }catch(e){
    if(res.headersSent) return res.destroy();
    return res.status(502).json({error:String(e.message || 'Gagal mengambil media.')});
  }
}
