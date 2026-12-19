import {sql} from '@vercel/postgres';
import {ensure,method,currentUser,quota} from '../lib/_lib.js';

export default async function handler(req,res){
 if(!method(req,res,['GET','POST','PUT','PATCH','DELETE'])||!await ensure(req,res))return;
 const u=await currentUser(req);
 if(!u)return res.status(401).json({error:'Silakan login terlebih dahulu.'});

 // GET: Admin list of all redeem codes OR User's redeem history
 if(req.method==='GET'){
  const scope=req.query?.scope||'';
  if(scope==='admin'){
   if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});
   const r=await sql`SELECT id,code,tokens,max_uses,used_count,expires_at,active,created_at FROM rch_redeem_codes ORDER BY id DESC LIMIT 100`;
   return res.json({codes:r.rows});
  }
  const r=await sql`SELECT id,code_text,tokens,claimed_at FROM rch_redeem_claims WHERE user_id=${u.id} ORDER BY id DESC LIMIT 30`;
  return res.json({claims:r.rows});
 }

 // POST: User claims a redeem code
 if(req.method==='POST'){
  const rawCode=String(req.body?.code||'').trim().toUpperCase();
  if(!rawCode||rawCode.length<3||rawCode.length>32)return res.status(400).json({error:'Format kode redeem tidak valid.'});
  const found=await sql`SELECT * FROM rch_redeem_codes WHERE code=${rawCode}`;
  const c=found.rows[0];
  if(!c)return res.status(404).json({error:'Kode redeem tidak ditemukan.'});
  if(!c.active)return res.status(400).json({error:'Kode redeem sudah dinonaktifkan.'});
  if(c.expires_at&&new Date(c.expires_at)<=new Date())return res.status(400).json({error:'Kode redeem sudah kadaluarsa.'});
  if(Number(c.used_count)>=Number(c.max_uses))return res.status(400).json({error:'Kuota pemakaian kode redeem ini sudah habis.'});

  const already=await sql`SELECT id FROM rch_redeem_claims WHERE code_id=${c.id} AND user_id=${u.id}`;
  if(already.rows.length)return res.status(409).json({error:'Kamu sudah pernah menukar kode ini sebelumnya.'});

  const updated=await sql`
   UPDATE rch_redeem_codes
   SET used_count=used_count+1
   WHERE id=${c.id} AND active=TRUE AND used_count < max_uses AND (expires_at IS NULL OR expires_at > NOW())
   RETURNING id,code,tokens,max_uses,used_count
  `;
  if(!updated.rows.length)return res.status(409).json({error:'Kode redeem baru saja habis atau kadaluarsa.'});

  try{
   await sql`INSERT INTO rch_redeem_claims(code_id,user_id,code_text,tokens) VALUES(${c.id},${u.id},${c.code},${c.tokens})`;
  }catch(e){
   await sql`UPDATE rch_redeem_codes SET used_count=GREATEST(0,used_count-1) WHERE id=${c.id}`;
   return res.status(409).json({error:'Kamu sudah pernah menukar kode ini.'});
  }

  const fresh=await sql`
   UPDATE rch_users SET bonus_tokens=bonus_tokens+${c.tokens}
   WHERE id=${u.id}
   RETURNING id,username,role,daily_limit,used_today,usage_day,bonus_tokens
  `;
  return res.json({
   ok:true,
   code:c.code,
   tokens:c.tokens,
   message:`Berhasil! +${c.tokens} token ditambahkan ke akunmu.`,
   quota:quota(fresh.rows[0])
  });
 }

 // Admin-only operations below
 if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});

 // PUT: Create a new redeem code
 if(req.method==='PUT'){
  const code=String(req.body?.code||'').trim().toUpperCase().replace(/\s+/g,'-');
  const tokens=Number(req.body?.tokens);
  const maxUses=Number(req.body?.maxUses);
  const expiresRaw=req.body?.expiresAt?String(req.body.expiresAt).trim():'';
  if(!/^[A-Z0-9_-]{3,32}$/.test(code))return res.status(400).json({error:'Kode harus 3–32 karakter (huruf, angka, - atau _).'});
  if(!Number.isInteger(tokens)||tokens<1||tokens>100000)return res.status(400).json({error:'Jumlah token harus 1–100.000.'});
  if(!Number.isInteger(maxUses)||maxUses<1||maxUses>100000)return res.status(400).json({error:'Total kuota kode harus 1–100.000.'});
  let expiresIso=null;
  if(expiresRaw){
   const d=new Date(expiresRaw);
   if(Number.isNaN(d.getTime()))return res.status(400).json({error:'Format batas waktu tidak valid.'});
   expiresIso=d.toISOString();
  }
  try{
   const r=await sql`
    INSERT INTO rch_redeem_codes(code,tokens,max_uses,expires_at,created_by)
    VALUES(${code},${tokens},${maxUses},${expiresIso},${u.id})
    RETURNING id,code,tokens,max_uses,used_count,expires_at,active,created_at
   `;
   return res.json({ok:true,item:r.rows[0]});
  }catch(e){
   return res.status(409).json({error:'Kode redeem tersebut sudah ada. Gunakan kode lain.'});
  }
 }

 // PATCH: Toggle active status of a redeem code
 if(req.method==='PATCH'){
  const id=Number(req.body?.id);
  const active=Boolean(req.body?.active);
  if(!Number.isInteger(id)||id<1)return res.status(400).json({error:'ID kode tidak valid.'});
  await sql`UPDATE rch_redeem_codes SET active=${active} WHERE id=${id}`;
  return res.json({ok:true});
 }

 // DELETE: Remove a redeem code
 if(req.method==='DELETE'){
  const id=Number(req.body?.id||req.query?.id);
  if(!Number.isInteger(id)||id<1)return res.status(400).json({error:'ID kode tidak valid.'});
  await sql`DELETE FROM rch_redeem_codes WHERE id=${id}`;
  return res.json({ok:true});
 }
}
