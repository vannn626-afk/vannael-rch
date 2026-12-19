import crypto from 'node:crypto';
import {sql} from '@vercel/postgres';
import {ensure,method,currentUser,SHOP_PACKAGES} from '../lib/_lib.js';

function makeOrderCode(){
 const d=new Date();
 const y=String(d.getFullYear()).slice(-2);
 const m=String(d.getMonth()+1).padStart(2,'0');
 const day=String(d.getDate()).padStart(2,'0');
 const rand=crypto.randomBytes(2).toString('hex').toUpperCase();
 return `VRCH-${y}${m}${day}-${rand}`;
}

export default async function handler(req,res){
 if(!method(req,res,['GET','POST','PATCH'])||!await ensure(req,res))return;
 const u=await currentUser(req);
 if(!u)return res.status(401).json({error:'Silakan login terlebih dahulu.'});

 // GET: User's orders or Admin's all orders
 if(req.method==='GET'){
  const scope=req.query?.scope||'';
  if(scope==='admin'){
   if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});
   const r=await sql`
    SELECT id,order_code,user_id,username,buyer_name,package_id,package_name,tokens,price,payment_method,note,status,processed_at,created_at
    FROM rch_orders
    ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, id DESC
    LIMIT 150
   `;
   return res.json({orders:r.rows,packages:SHOP_PACKAGES});
  }
  const r=await sql`
   SELECT id,order_code,username,buyer_name,package_id,package_name,tokens,price,payment_method,note,status,processed_at,created_at
   FROM rch_orders
   WHERE user_id=${u.id}
   ORDER BY id DESC
   LIMIT 30
  `;
  return res.json({orders:r.rows,packages:SHOP_PACKAGES});
 }

 // POST: User creates a shop order
 if(req.method==='POST'){
  const packageId=String(req.body?.packageId||'').trim();
  const buyerName=String(req.body?.buyerName||'').trim();
  const paymentMethod=String(req.body?.paymentMethod||'QRIS / DANA').trim().slice(0,40);
  const note=String(req.body?.note||'').trim().slice(0,200);
  const pkg=SHOP_PACKAGES.find(p=>p.id===packageId);
  if(!pkg)return res.status(400).json({error:'Paket token tidak valid.'});
  if(buyerName.length<2||buyerName.length>60)return res.status(400).json({error:'Masukkan nama pembeli (2–60 karakter).'});

  let orderCode=makeOrderCode();
  for(let i=0;i<3;i++){
   try{
    const r=await sql`
     INSERT INTO rch_orders(order_code,user_id,username,buyer_name,package_id,package_name,tokens,price,payment_method,note,status)
     VALUES(${orderCode},${u.id},${u.username},${buyerName},${pkg.id},${pkg.name},${pkg.tokens},${pkg.price},${paymentMethod},${note},'pending')
     RETURNING id,order_code,username,buyer_name,package_id,package_name,tokens,price,payment_method,note,status,created_at
    `;
    return res.json({ok:true,order:r.rows[0]});
   }catch(e){
    orderCode=makeOrderCode();
   }
  }
  return res.status(500).json({error:'Gagal membuat ID pesanan. Coba lagi.'});
 }

 // PATCH: Admin approves or rejects an order
 if(req.method==='PATCH'){
  if(u.role!=='admin')return res.status(403).json({error:'Admin only.'});
  const id=Number(req.body?.id);
  const action=String(req.body?.action||'').trim();
  if(!Number.isInteger(id)||id<1||!['approve','reject'].includes(action)){
   return res.status(400).json({error:'Data aksi pesanan tidak valid.'});
  }

  if(action==='approve'){
   const r=await sql`
    UPDATE rch_orders
    SET status='completed',processed_by=${u.id},processed_at=NOW()
    WHERE id=${id} AND status='pending'
    RETURNING id,order_code,user_id,username,tokens,package_name,status
   `;
   const ord=r.rows[0];
   if(!ord)return res.status(409).json({error:'Pesanan sudah diproses sebelumnya atau tidak ditemukan.'});
   await sql`UPDATE rch_users SET bonus_tokens=bonus_tokens+${ord.tokens} WHERE id=${ord.user_id}`;
   return res.json({ok:true,order:ord,message:`Pesanan ${ord.order_code} diproses! +${ord.tokens} token masuk ke @${ord.username}.`});
  }

  const r=await sql`
   UPDATE rch_orders
   SET status='rejected',processed_by=${u.id},processed_at=NOW()
   WHERE id=${id} AND status='pending'
   RETURNING id,order_code,username,status
  `;
  const ord=r.rows[0];
  if(!ord)return res.status(409).json({error:'Pesanan sudah diproses sebelumnya atau tidak ditemukan.'});
  return res.json({ok:true,order:ord,message:`Pesanan ${ord.order_code} ditolak.`});
 }
}
