import {signedIn,cloudList,cloudSave,cloudDelete} from './account.js';
const dbName = 'golosovaya-studio';
let database;

function openDatabase() {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('takes', {keyPath:'id'});
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return database;
}

export async function listTakes() {
  if(signedIn())return (await cloudList('take')).map(file=>({...file.metadata,cloudId:file.id}));
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction('takes').objectStore('takes').getAll();
    req.onsuccess = () => resolve(req.result.sort((a,b) => b.created - a.created));
    req.onerror = () => reject(req.error);
  });
}

export async function saveTake(take) {
  if(signedIn())return cloudSave(take.id,'take',take.script.slice(0,70),take);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('takes', 'readwrite');
    const store = tx.objectStore('takes');
    store.put(take);
    const req = store.getAllKeys();
    req.onsuccess = () => {
      for (const key of req.result.slice(0, -12)) store.delete(key);
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteTake(id) {
  if(signedIn())return cloudDelete(id);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('takes', 'readwrite');
    tx.objectStore('takes').delete(id);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

export async function getLocalTake(id){const db=await openDatabase();return new Promise((resolve,reject)=>{const req=db.transaction('takes').objectStore('takes').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
