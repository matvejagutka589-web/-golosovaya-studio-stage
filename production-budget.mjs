// Zero-spend production readiness and budget guard.
// Records a proposed cost ceiling but NEVER provisions or dispatches GPU.
export class BudgetGateError extends Error {
 constructor(statusCode,message){super(message);this.name='BudgetGateError';this.statusCode=statusCode;}
}
const fail=(code,message)=>{throw new BudgetGateError(code,message);};
export function evaluateProductionBudget({
 order,estimatedGpuCostCents,maxGpuCostCents,ownerConfirmation
}={}){
 if(!order||order.status!=='PAID_STRIPE_CONFIRMED'||
  order.reviewAudit?.method!=='stripe_signed_webhook'||
  order.reviewAudit?.mode!=='live')
  fail(409,'Для планирования GPU требуется реальная оплата Stripe в live-режиме, подтверждённая webhook.');
 const amount=order.quote?.amountCents;
 if(!Number.isSafeInteger(amount)||amount<100)fail(409,'Неизвестна сумма поступления клиента.');
 const expected=Number(estimatedGpuCostCents),ceiling=Number(maxGpuCostCents);
 if(!Number.isSafeInteger(expected)||!Number.isSafeInteger(ceiling)||
  expected<100||ceiling<expected)
  fail(400,'Задай подтверждённую оценку стоимости GPU и бюджет в центах (бюджет не ниже оценки).');
 // Conservative provisional ceiling; not a precise processor fee forecast.
 // Reserve at least 35% of gross for processing, refunds and operating costs.
 const maximum=Math.floor(amount*0.65);
 if(ceiling>maximum)fail(409,'Бюджет GPU не может превышать 65% суммы заказа: требуется резерв на комиссии и расходы.');
 if(ownerConfirmation!=='GPU_BUDGET_REVIEWED_NO_SPEND')
  fail(403,'Нужно явное согласие владельца только на запись плана, не на расходы.');
 return {
  status:'AWAITING_FUNDED_GPU_PROVIDER',
  maxGpuCostCents:ceiling,estimatedGpuCostCents:expected,
  customerPaidCents:amount,
  reservedBudgetCents:0,
  providerJobId:null,ownerGpuSpendAuthorized:false,
  gpuDispatchAuthorized:false,
  note:'Бюджет записан, но внешний GPU и предоплаченные клиентом кредиты ещё не проверены. Запуск запрещён.'
 };
}
export function publicProductionStatus(order){
 if(order?.production?.status==='AWAITING_FUNDED_GPU_PROVIDER')
  return {status:'AWAITING_FUNDED_GPU_PROVIDER',maxGpuCostCents:order.production.maxGpuCostCents,
   estimatedGpuCostCents:order.production.estimatedGpuCostCents,
   gpuDispatchAuthorized:false,providerJobId:null,
   note:'Ожидается подтверждение внешнего GPU и отдельного источника покрытия расходов.'};
 return {status:order?.status==='PAID_STRIPE_CONFIRMED'?'NOT_PLANNED':'PAYMENT_NOT_VERIFIED',
  gpuDispatchAuthorized:false,providerJobId:null,
  note:order?.status==='PAID_STRIPE_CONFIRMED'
   ?'После подтверждения реальной оплаты требуется бюджет и доступный клиентом оплаченный GPU.'
   :'Требуется настоящая подтверждённая оплата; тестовый Stripe и ручные пометки не запускают GPU.'};
}
