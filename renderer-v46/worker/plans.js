export const plans={
 free:{id:'free',name:'Бесплатный',price:0,tokens:5000,projects:3,clones:1,storage:30_000_000,features:['5 студийных голосов','Мастеринг и ремарки','WAV, MP3, SRT и пакет CapCut','3 облачных проекта · 1 клон']},
 creator:{id:'creator',name:'Автор',price:590,tokens:30000,projects:30,clones:5,storage:300_000_000,features:['Всё из бесплатного','30 000 токенов каждый месяц','30 облачных проектов · 5 клонов','HD-клон при подключённом движке']},
 pro:{id:'pro',name:'Pro',price:1490,tokens:120000,projects:150,clones:20,storage:1_000_000_000,features:['Всё из тарифа Автор','120 000 токенов каждый месяц','150 облачных проектов · 20 клонов','Для регулярного выпуска роликов']}
};
export const topup={id:'topup',name:'Ещё 10 000 токенов',price:290,tokens:10000};
export function applyPlanAccess(user,env={}){if(!user)return null;const ids=new Set(String(env.PRO_ACCESS_USER_IDS||'').split(',').map(id=>id.trim()).filter(Boolean));return ids.has(user.id)?{...user,complimentaryPro:true}:user;}
export function currentPlan(user){if(user?.complimentaryPro)return plans.pro;return plans[user?.plan]&&user.plan!=='free'&&user.paid_until>Date.now()?plans[user.plan]:plans.free;}
export function periodFor(user){return user?.complimentaryPro||currentPlan(user).id==='free'?'free:'+new Date().toISOString().slice(0,7):user.quota_period;}
// These particular foreign processors are not a checkout path for a Belarusian seller.
// A Belarusian card route needs a local acquirer contract; crypto needs a separate legal review.
const foreignProcessorCountry=env=>Boolean(env.MERCHANT_COUNTRY&&env.MERCHANT_COUNTRY.toUpperCase()!=='BY');
export const billingReady=env=>Boolean(foreignProcessorCountry(env)&&env.STRIPE_SECRET_KEY&&env.STRIPE_WEBHOOK_SECRET&&env.MERCHANT_NAME&&env.SUPPORT_EMAIL&&env.COMMERCIAL_TTS_APPROVED==='true'&&env.AZURE_SPEECH_KEY&&env.AZURE_SPEECH_REGION&&env.STRIPE_PRICE_CREATOR&&env.STRIPE_PRICE_PRO&&env.STRIPE_PRICE_TOPUP&&env.SALES_ENABLED==='true'&&env.RESEND_API_KEY&&env.MAIL_FROM&&env.DEVICE_QA_APPROVED==='true'&&env.PAYMENTS_QA_APPROVED==='true'&&env.VOICE_QA_APPROVED==='true'&&env.LEGAL_REVIEW_APPROVED==='true');
export const cryptoReady=env=>Boolean(foreignProcessorCountry(env)&&env.NOWPAYMENTS_API_KEY&&env.NOWPAYMENTS_IPN_SECRET&&env.MERCHANT_NAME&&env.SUPPORT_EMAIL&&env.SALES_ENABLED==='true'&&env.RESEND_API_KEY&&env.MAIL_FROM&&env.COMMERCIAL_TTS_APPROVED==='true'&&env.DEVICE_QA_APPROVED==='true'&&env.PAYMENTS_QA_APPROVED==='true'&&env.VOICE_QA_APPROVED==='true'&&env.LEGAL_REVIEW_APPROVED==='true');
export const bepaidPrices=env=>Object.fromEntries(['creator','pro','topup'].map(id=>[id,Number(env['BEPAID_PRICE_'+id.toUpperCase()])]));
export const bepaidReady=env=>Boolean(env.MERCHANT_COUNTRY?.toUpperCase()==='BY'&&env.BEPAID_SHOP_ID&&env.BEPAID_SECRET_KEY&&Object.values(bepaidPrices(env)).every(n=>Number.isSafeInteger(n)&&n>=100)&&env.MERCHANT_NAME&&env.SUPPORT_EMAIL&&env.SALES_ENABLED==='true'&&env.RESEND_API_KEY&&env.MAIL_FROM&&env.COMMERCIAL_TTS_APPROVED==='true'&&env.DEVICE_QA_APPROVED==='true'&&env.PAYMENTS_QA_APPROVED==='true'&&env.VOICE_QA_APPROVED==='true'&&env.LEGAL_REVIEW_APPROVED==='true');
