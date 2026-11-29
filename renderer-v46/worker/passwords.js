import {pbkdf2Async} from '@noble/hashes/pbkdf2.js';
import {sha256} from '@noble/hashes/sha2.js';
export const passwordIterations=600000;
export async function passwordHash(password,salt,iterations=passwordIterations){const encoder=new TextEncoder();let value;try{const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);value=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations},key,256));}catch{value=await pbkdf2Async(sha256,encoder.encode(password),encoder.encode(salt),{c:iterations,dkLen:32,asyncTick:10});}return Array.from(value,b=>b.toString(16).padStart(2,'0')).join('');}
export function equalHash(left,right){if(typeof left!=='string'||typeof right!=='string'||left.length!==right.length)return false;let difference=0;for(let i=0;i<left.length;i++)difference|=left.charCodeAt(i)^right.charCodeAt(i);return difference===0;}
