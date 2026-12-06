import {isIP} from 'node:net';
export function parseIP(value) {
 if(typeof value!=='string')return null;
 const ip=value.trim();
 return isIP(ip)&&!ip.includes('%')?ip:null;
}
export function requestIP(req) {
 // Use the same gateway-provided address as CAPI; never accept an IP in a visitor's form payload.
 return parseIP(req.headers.get('x-forwarded-for')?.split(',')[0]);
}
