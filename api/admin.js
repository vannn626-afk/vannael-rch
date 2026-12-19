import {sql} from '@vercel/postgres';
import {ensure,method,currentUser,quota} from '../lib/_lib.js';
export default async function handler(req,res){
 if(!method(req,res,['GET','PATCH'])||!await ensure(req,res))return;
 const u=await currentUser(req);if(!u)return res.status(401).json({error:'Login diperlukan.'});if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});
 if(req.method==='PATCH'){
  const id=Number(req.body?.id),dailyLimit=Number(req.body?.dailyLimit),disabled=Boolean(req.body?.disabled),role=req.body?.role==='admin'?'admin':'user';
  const hasBonus=req.body?.bonusTokens!==undefined&&req.body?.bonusTokens!==null&&req.body?.bonusTokens!=='';
  const bonusTokens=hasBonus?Number(req.body.bonusTokens):null;
  if(!Number.isInteger(id)||id<1||!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>10000)return res.status(400).json({error:'Data tidak valid.'});
  if(hasBonus&&(!Number.isInteger(bonusTokens)||bonusTokens<0||bonusTokens>1000000))return res.status(400).json({error:'Jumlah token bonus tidak valid.'});
  if(String(id)===String(u.id)&&(disabled||role!=='admin'))return res.status(400).json({error:'Tidak dapat menurunkan akses akun sendiri.'});
  if(hasBonus){
    await sql`UPDATE rch_users SET daily_limit=${role==='admin'?0:dailyLimit},role=${role},disabled=${disabled},bonus_tokens=${bonusTokens} WHERE id=${id}`;
  } else {
    await sql`UPDATE rch_users SET daily_limit=${role==='admin'?0:dailyLimit},role=${role},disabled=${disabled} WHERE id=${id}`;
  }
  return res.json({ok:true});
 }
 const [a,b,c,d,e]=await Promise.all([
  sql`SELECT COUNT(*)::int n FROM rch_users WHERE role='user'`,
  sql`SELECT COUNT(*)::int n FROM rch_reactions WHERE status='success'`,
  sql`SELECT COUNT(*)::int n FROM rch_reactions WHERE status='success' AND created_at::date=CURRENT_DATE`,
  sql`SELECT COUNT(*)::int n FROM rch_orders WHERE status='pending'`,
  sql`SELECT COUNT(*)::int n FROM rch_redeem_codes WHERE active=TRUE AND used_count < max_uses AND (expires_at IS NULL OR expires_at > NOW())`
 ]);
 const rows=await sql`SELECT id,username,role,daily_limit,used_today,usage_day,bonus_tokens,disabled,created_at FROM rch_users ORDER BY id DESC LIMIT 200`;
 res.json({
  stats:{users:a.rows[0].n,reactions:b.rows[0].n,today:c.rows[0].n,pendingOrders:d.rows[0].n,activeCodes:e.rows[0].n},
  usersList:rows.rows.map(x=>({...x,quota:quota(x)}))
 });
}
