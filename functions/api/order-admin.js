import {listOrders,updateOrder,respond} from '../_lib/order-core.mjs';
export function onRequestGet({request,env}){return listOrders(request,env);}
export function onRequestPost({request,env}){return updateOrder(request,env);}
export function onRequest(){return respond({error:'Метод не поддерживается.'},405);}
