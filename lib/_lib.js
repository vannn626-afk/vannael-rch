import { sql } from '@vercel/postgres';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export const API_URL='https://api.izzxd.my.id/api/whatsapp/reactch';
// Same built-in fallback mechanism as the migrated WhatsApp bot.
// It is intentionally server-side and never sent to the browser.
const BUILTIN_RCH_KEY=Buffer.from('aXp6eGQtZzd2dmV4bQ==','base64').toString('utf8');
export const RCH_KEY=process.env.RCH_API_KEY || BUILTIN_RCH_KEY;

export const SHOP_PACKAGES=[
  {id:'starter',name:'Starter Pack',tokens:50,price:3000,badge:'Paling Laris',desc:'Cocok buat coba-coba & boost postingan harian.'},
  {id:'boost',name:'Boost Pack',tokens:120,price:6000,badge:'Hemat 17%',desc:'Lebih lega buat kamu yang aktif update channel.'},
  {id:'pro',name:'Pro Pack',tokens:300,price:12000,badge:'Hemat 33%',desc:'Pilihan favorit kreator channel berkembang.'},
  {id:'sultan',name:'Sultan Pack',tokens:750,price:25000,badge:'Hemat 44%',desc:'Stok token melimpah tanpa khawatir cepat habis.'},
  {id:'vip',name:'VIP Pack',tokens:2000,price:55000,badge:'Super Hemat',desc:'Paket terbesar dengan harga per token termurah.'}
];

let _initDone=false;

export async function init(){
  if(_initDone)return;
  await sql`CREATE TABLE IF NOT EXISTS rch_users(
    id BIGSERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user', daily_limit INTEGER NOT NULL DEFAULT 5,
    used_today INTEGER NOT NULL DEFAULT 0, usage_day DATE, disabled BOOLEAN NOT NULL DEFAULT FALSE,
    bonus_tokens INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await sql`ALTER TABLE rch_users ADD COLUMN IF NOT EXISTS bonus_tokens INTEGER NOT NULL DEFAULT 0`;
  await sql`CREATE TABLE IF NOT EXISTS rch_reactions(
    id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES rch_users(id),
    url TEXT NOT NULL, emoji TEXT NOT NULL, status TEXT NOT NULL, api_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS rch_redeem_codes(
    id BIGSERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    tokens INTEGER NOT NULL,
    max_uses INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by BIGINT REFERENCES rch_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS rch_redeem_claims(
    id BIGSERIAL PRIMARY KEY,
    code_id BIGINT NOT NULL REFERENCES rch_redeem_codes(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES rch_users(id) ON DELETE CASCADE,
    code_text TEXT NOT NULL,
    tokens INTEGER NOT NULL,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(code_id, user_id)
  )`;
  await sql`CREATE TABLE IF NOT EXISTS rch_orders(
    id BIGSERIAL PRIMARY KEY,
    order_code TEXT UNIQUE NOT NULL,
    user_id BIGINT NOT NULL REFERENCES rch_users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    package_id TEXT NOT NULL,
    package_name TEXT NOT NULL,
    tokens INTEGER NOT NULL,
    price INTEGER NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'QRIS / DANA',
    note TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    processed_by BIGINT REFERENCES rch_users(id),
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  if(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD){
    const username=process.env.ADMIN_USERNAME.trim().toLowerCase();
    const found=await sql`SELECT id FROM rch_users WHERE username=${username}`;
    if(!found.rows.length){
      const hash=await bcrypt.hash(process.env.ADMIN_PASSWORD,12);
      await sql`INSERT INTO rch_users(username,password_hash,role,daily_limit) VALUES(${username},${hash},'admin',0)`;
    } else await sql`UPDATE rch_users SET role='admin',daily_limit=0 WHERE username=${username}`;
  }
  _initDone=true;
}

export function tokenFor(user){return jwt.sign({id:String(user.id)},process.env.JWT_SECRET,{expiresIn:'7d'});}
export function cookie(token){return `vr_session=${token}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=604800`;}
export function clearCookie(){return 'vr_session=; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=0';}
export function readToken(req){
  const raw=req.headers.cookie||'';
  const match=raw.match(/(?:^|;\s*)vr_session=([^;]+)/);
  if(!match)return null;
  try{return jwt.verify(decodeURIComponent(match[1]),process.env.JWT_SECRET);}catch{return null;}
}
export async function currentUser(req){
  const payload=readToken(req); if(!payload)return null;
  const r=await sql`SELECT id,username,role,daily_limit,used_today,usage_day,bonus_tokens,disabled FROM rch_users WHERE id=${payload.id}`;
  const u=r.rows[0]; return u&&!u.disabled?u:null;
}
export function quota(u){
  if(u.role==='admin')return {unlimited:true,limit:null,used:0,dailyRemaining:null,bonus:0,remaining:null};
  const day=new Date().toISOString().slice(0,10);
  const same=u.usage_day && new Date(u.usage_day).toISOString().slice(0,10)===day;
  const used=same?Number(u.used_today):0, limit=Number(u.daily_limit);
  const dailyRemaining=Math.max(0,limit-used);
  const bonus=Math.max(0,Number(u.bonus_tokens||0));
  return {unlimited:false,limit,used,dailyRemaining,bonus,remaining:dailyRemaining+bonus};
}
export function json(res,status,data,extra={}){return res.status(status).setHeader('Cache-Control','no-store').setHeader('Content-Type','application/json').setHeader('Set-Cookie',extra.cookie||'').json(data);}
export function method(req,res,allowed){if(!allowed.includes(req.method)){res.setHeader('Allow',allowed.join(', '));res.status(405).json({error:'Method not allowed'});return false;}return true;}
export async function ensure(req,res){
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32){res.status(500).json({error:'JWT_SECRET belum dikonfigurasi.'});return false;}
  try{await init();return true;}catch(e){_initDone=false;console.error('[DB INIT]',e);res.status(500).json({error:'Database belum siap. Hubungkan Postgres Neon di Vercel.'});return false;}
}
