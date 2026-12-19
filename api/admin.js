import {sql} from '@vercel/postgres';
import {ensure,method,currentUser,quota} from '../lib/_lib.js';
export default async function handler(req,res){
 if(!method(req,res,['GET','PATCH'])||!await ensure(req,res))return;
 const u=await currentUser(req);if(!u)return res.status(401).json({error:'Login diperlukan.'});if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});
 if(req.method==='PATCH'){
  const id=Number(req.body?.id),dailyLimit=Number(req.body?.dailyLimit),disabled=Boolean(req.body?.disabled),role=req.body?.role==='admin'?'admin':'user';
  if(!Number.isInteger(id)||id<1||!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>10000)return res.status(400).json({error:'Data tidak valid.'});
  if(String(id)===String(u.id)&&(disabled||role!=='admin'))return res.status(400).json({error:'Tidak dapat menurunkan akses akun sendiri.'});
  await sql`UPDATE rch_users SET daily_limit=${role==='admin'?0:dailyLimit},role=${role},disabled=${disabled} WHERE id=${id}`;
  return res.json({ok:true});
 }
 const [a,b,c]=await Promise.all([sql`SELECT COUNT(*)::int n FROM rch_users WHERE role='user'`,sql`SELECT COUNT(*)::int n FROM rch_reactions WHERE status='success'`,sql`SELECT COUNT(*)::int n FROM rch_reactions WHERE status='success' AND created_at::date=CURRENT_DATE`]);
 const rows=await sql`SELECT id,username,role,daily_limit,used_today,usage_day,disabled,created_at FROM rch_users ORDER BY id DESC LIMIT 200`;
 res.json({stats:{users:a.rows[0].n,reactions:b.rows[0].n,today:c.rows[0].n},usersList:rows.rows.map(x=>({...x,quota:quota(x)}))});
}