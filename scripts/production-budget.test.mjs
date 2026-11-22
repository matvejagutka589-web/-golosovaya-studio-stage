import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateProductionBudget,publicProductionStatus,BudgetGateError} from '../production-budget.mjs';

function order(mode='live'){
 return {status:'PAID_STRIPE_CONFIRMED',
  reviewAudit:{method:'stripe_signed_webhook',mode,eventId:'evt_12345'},
  quote:{amountCents:2000,currency:'EUR'}};
}
const request=o=>({order:o,estimatedGpuCostCents:600,maxGpuCostCents:1000,
 ownerConfirmation:'GPU_BUDGET_REVIEWED_NO_SPEND'});
test('real signed live payment permits ONLY a non-spending GPU budget plan',()=>{
 const x=evaluateProductionBudget(request(order()));
 assert.equal(x.status,'AWAITING_FUNDED_GPU_PROVIDER');
 assert.equal(x.maxGpuCostCents,1000);
 assert.equal(x.estimatedGpuCostCents,600);
 assert.equal(x.customerPaidCents,2000);
 assert.equal(x.reservedBudgetCents,0);
 assert.equal(x.ownerGpuSpendAuthorized,false);
 assert.equal(x.gpuDispatchAuthorized,false);
 assert.equal(x.providerJobId,null);
});
test('test-mode payment, unpaid order and manual owner review all fail live production gate',()=>{
 for(const o of [
  order('test'),
  {...order(),status:'AWAITING_PAYMENT'},
  {...order(),status:'PAID_REVIEWED'},
  {...order(),reviewAudit:{method:'manual_owner_review',mode:'live'}}
 ]){
  assert.throws(()=>evaluateProductionBudget(request(o)),BudgetGateError);
 }
});
test('budget must fit estimate and reserve at least 35 percent of customer price',()=>{
 const o=order();
 for(const args of [
  {estimatedGpuCostCents:0,maxGpuCostCents:0},
  {estimatedGpuCostCents:1500,maxGpuCostCents:1000},
  {estimatedGpuCostCents:1000,maxGpuCostCents:1301},
  {estimatedGpuCostCents:NaN,maxGpuCostCents:500},
  {estimatedGpuCostCents:501,maxGpuCostCents:500}
 ]){
  assert.throws(()=>evaluateProductionBudget({...request(o),...args}),BudgetGateError);
 }
});
test('budget planning explicitly forbids spending even with real customer funds',()=>{
 assert.throws(()=>evaluateProductionBudget({...request(order()),
  ownerConfirmation:'BUY_GPU_NOW'}),{statusCode:403});
 const preview=publicProductionStatus({status:'PAID_STRIPE_CONFIRMED'});
 assert.equal(preview.gpuDispatchAuthorized,false);
 assert.equal(preview.status,'NOT_PLANNED');
 const pending=publicProductionStatus({production:evaluateProductionBudget(request(order()))});
 assert.equal(pending.status,'AWAITING_FUNDED_GPU_PROVIDER');
 assert.equal(pending.gpuDispatchAuthorized,false);
});
