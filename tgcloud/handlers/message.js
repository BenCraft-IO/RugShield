import { api } from 'sdk';
import { act } from '../lib/actions.js';
export default async function(message){
  if(!message.text||!message.from) return;
  if(/\b(seed phrase|private key|mnemonic)\b/i.test(message.text)&&message.text.trim().split(/\s+/).length>6){
    await api.sendMessage({chat_id:message.chat.id,text:'🛑 Never send seed phrase/private key in chat. RugShield paper mode never needs it.'}); return; }
  const notify=async t=>api.sendMessage({chat_id:message.chat.id,text:t});
  const r=await act(message.from.id,message.text,notify);
  await api.sendMessage({chat_id:message.chat.id,text:r.text,reply_markup:r.keyboard});
}
