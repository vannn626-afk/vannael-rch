import {sql} from '@vercel/postgres';
import {ensure,method,currentUser,quota,RCH_KEY,API_URL} from '../lib/_lib.js';

const LINK_RE = /^https?:\/\/(?:www\.)?whatsapp\.com\/channel\/[A-Za-z0-9_-]+\/\d+\/?$/i;
const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?/gu;

export default async function handler(req,res){
  if(!method(req,res,['POST']) || !await ensure(req,res)) return;
  const u = await currentUser(req);
  if(!u) return res.status(401).json({error:'Silakan login terlebih dahulu.'});

  const url = String(req.body?.url || '').trim();
  const reactionInput = String(req.body?.reaction || '').trim();
  if(!LINK_RE.test(url)){
    return res.status(400).json({error:'Link postingan WhatsApp Channel tidak valid. Gunakan link postingan dengan ID angka di bagian akhir.'});
  }
  const reaction = (reactionInput.match(EMOJI_RE) || []).join('');
  if(!reaction){
    return res.status(400).json({error:'Masukkan minimal satu emoji reaction.'});
  }
  if([...reaction].length > 12){
    return res.status(400).json({error:'Emoji reaction terlalu panjang. Maksimal 12 karakter.'});
  }

  const q = quota(u);
  if(!q.unlimited && q.remaining <= 0){
    return res.status(429).json({error:'Kuota harian dan token bonus habis. Hubungi admin untuk bantuan.',quota:q});
  }

  try{
    const target = new URL(API_URL);
    target.searchParams.set('url',url);
    target.searchParams.set('reaction',reaction);
    target.searchParams.set('apikey',RCH_KEY);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(),60000);
    let response, data;
    try{
      response = await fetch(target,{
        signal:ctrl.signal,
        headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
      });
      data = await response.json().catch(() => ({}));
    } finally {
      clearTimeout(timer);
    }

    const ok = response.ok && (
      data.status === true ||
      data.success === true ||
      data.status === 'success' ||
      data.status === 200 ||
      data.code === 200
    );

    if(!ok){
      const error = String(data.message || data.msg || data.error?.message ||
        (typeof data.error === 'string' ? data.error : '') || 'Respons API tidak valid.').slice(0,400);
      await sql`INSERT INTO rch_reactions(user_id,url,emoji,status,api_message)
        VALUES(${u.id},${url},${reaction},'failed',${error})`;
      return res.status(502).json({error});
    }

    if(u.role !== 'admin'){
      if(q.dailyRemaining > 0){
        await sql`UPDATE rch_users
          SET used_today=CASE WHEN usage_day=CURRENT_DATE THEN used_today+1 ELSE 1 END,
              usage_day=CURRENT_DATE
          WHERE id=${u.id}`;
      } else {
        await sql`UPDATE rch_users
          SET bonus_tokens=GREATEST(0,bonus_tokens-1)
          WHERE id=${u.id}`;
      }
    }

    const message = String(data.message || data.msg || 'Reaction berhasil dikirim').slice(0,400);
    await sql`INSERT INTO rch_reactions(user_id,url,emoji,status,api_message)
      VALUES(${u.id},${url},${reaction},'success',${message})`;
    const fresh = await sql`SELECT id,username,role,daily_limit,used_today,usage_day,bonus_tokens
      FROM rch_users WHERE id=${u.id}`;
    return res.json({ok:true,message,quota:quota(fresh.rows[0])});
  } catch(e){
    const error = e.name === 'AbortError' ? 'API timeout. Coba lagi sebentar.' : String(e.message || 'API error');
    await sql`INSERT INTO rch_reactions(user_id,url,emoji,status,api_message)
      VALUES(${u.id},${url},${reaction},'failed',${error.slice(0,400)})`;
    return res.status(502).json({error});
  }
}
