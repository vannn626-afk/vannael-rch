import bcrypt from 'bcryptjs';
import {sql} from '@vercel/postgres';
import {ensure,method,tokenFor,cookie,quota} from '../lib/_lib.js';
export default async function handler(req,res){
 if(!method(req,res,['POST'])||!await ensure(req,res))return;
 const username=String(req.body?.username||'').trim().toLowerCase(),password=String(req.body?.password||'');
 if(!/^[a-z0-9_]{3,24}$/.test(username))return res.status(400).json({error:'Username 3–24 karakter: huruf, angka, underscore.'});
 if(password.length<8||password.length>72)return res.status(400).json({error:'Password harus 8–72 karakter.'});
 try{
  const hash=await bcrypt.hash(password,12);
  const r=await sql`INSERT INTO rch_users(username,password_hash,role,daily_limit) VALUES(${username},${hash},'user',5) RETURNING id,username,role,daily_limit,used_today,usage_day,bonus_tokens`;
  const u=r.rows[0];res.setHeader('Set-Cookie',cookie(tokenFor(u)));return res.json({user:{username:u.username,role:u.role,quota:quota(u)}});
 }catch(e){return res.status(409).json({error:'Username sudah digunakan.'});}
}
