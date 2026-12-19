import {clearCookie,method} from '../lib/_lib.js';
export default function handler(req,res){if(!method(req,res,['POST']))return;res.setHeader('Set-Cookie',clearCookie());res.json({ok:true});}