import {configured,respond,writeOrder} from '../_lib/order-core.mjs';
export function onRequestGet({env}){
 return respond({enabled:configured(env),storage:'Cloudflare KV',retentionDays:30,automaticPayment:false});
}
export function onRequestPost({request,env}){return writeOrder(request,env);}
