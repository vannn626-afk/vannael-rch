import omdown from '../lib/omdown.cjs';
import {ensure,method,currentUser} from '../lib/_lib.js';

export const config = { maxDuration: 60 };

export default async function handler(req,res){
  if(!method(req,res,['GET','POST']) || !await ensure(req,res)) return;
  if(!await currentUser(req)) return res.status(401).json({error:'Silakan login terlebih dahulu.'});
  try{
    if(req.method === 'GET'){
      const s = await omdown.stats();
      return res.json({stats: s.status ? s.stats : null});
    }
    const url = String(req.body?.url || '').trim();
    if(!/^https?:\/\/\S+$/i.test(url) || url.length > 2000) return res.status(400).json({error:'Link tidak valid.'});
    const platform = String(req.body?.platform || '');
    const picked = omdown.platforms().platforms.includes(platform) ? platform : undefined;
    const r = await omdown.download(url, picked);
    if(!r.status) return res.status(502).json({error:r.error || 'Gagal mengambil media.'});
    return res.json({platform:r.platform,time:r.time,data:r.data});
  }catch(e){
    return res.status(502).json({error:String(e.message || 'Gagal mengambil media.')});
  }
}
