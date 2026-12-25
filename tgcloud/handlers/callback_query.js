import { api } from 'sdk';
import { act } from '../lib/actions.js';
export default async function(q){
  await api.answerCallbackQuery({callback_query_id:q.id});
  const chatId=q.message?.chat?.id; if(!chatId||!q.from) return;
  const notify=async t=>api.sendMessage({chat_id:chatId,text:t});
  const r=await act(q.from.id,q.data||'',notify);
  await api.sendMessage({chat_id:chatId,text:r.text,reply_markup:r.keyboard});
}
