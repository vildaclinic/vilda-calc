import { randomUUID } from 'node:crypto';

// Model the submitted event ID separately from its encrypted contents. The
// recipient receives this identity as it would from a journal row or frame.
export async function expectedTestEvent(vault,eid) {
  const {slotId}=await vault.getSyncMaterial();
  return {slotId,epoch:0,eid};
}

export async function sealTestDelta(vault,payload) {
  const expected=await expectedTestEvent(vault,randomUUID());
  const env=await vault.encryptPayloadForCurrentUser({...payload,eventBinding:{version:1,...expected}});
  return {env,expected};
}

export async function sealTestEvent(vault,payload) {
  const expected=await expectedTestEvent(vault,randomUUID());
  const {env,bytes}=await vault._eventLog.encryptEvent(payload,{version:1,...expected});
  return {env,expected,bytes};
}

export async function deliverDirectDelta(vault, env) {
  const expected = await expectedTestEvent(vault, env.eid);
  return vault.applyEncryptedDelta(env, expected);
}
