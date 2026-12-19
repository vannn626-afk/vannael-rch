import bcrypt from 'bcryptjs';
import {sql} from '@vercel/postgres';
import {ensure,method,tokenFor,cookie,quota} from '../lib/_lib.js';
export default async function handler(req,res){
 if(!method(req,res,['POST'])||!await ensure(req,res))return;
 const username=String(req.body?.username||'').trim().toLowerCase(),password=String(req.body?.password||'');
 const r=await sql`SELECT * FROM rch_users WHERE username=${username}`;const u=r.rows[0];
 if(!u||u.disabled||!(await bcrypt.compare(password,u.password_hash)))return res.status(401).json({error:'Username atau password salah.'});
 res.setHeader('Set-Cookie',cookie(tokenFor(u)));return res.json({user:{username:u.username,role:u.role,quota:quota(u)}});
}