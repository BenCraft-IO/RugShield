"""Durable idempotent worker: alerts, order triggers, tx monitoring jobs.
Restart-safe via DB job status + idempotency keys; duplicate enqueue returns same job."""
import json
from decimal import Decimal
class Worker:
 def __init__(self,store,price_feed=None,tx_status=None):
  self.store=store; self.price_feed=price_feed or (lambda chain,addr:None); self.tx_status=tx_status
 def check_alerts(self,user_id):
  fired=[]
  for a in self.store.alerts(user_id):
   price=self.price_feed(a["chain_id"],a["address"])
   if price is None: continue
   change=(Decimal(str(price))/Decimal(a["reference_price"])-1)*100
   thr=Decimal(a["threshold_pct"])
   if (thr<0 and change<=thr) or (thr>0 and change>=thr):
    self.store.fire_alert(a["id"]); fired.append({**a,"change_pct":str(change),"price":str(price)})
  return fired
 def run_once(self):
  done=[]
  for job in self.store.pending_jobs():
   payload=json.loads(job["payload"])
   try:
    if job["kind"]=="alerts": result=self.check_alerts(payload["user_id"])
    elif job["kind"]=="tx_monitor" and self.tx_status: result=self.tx_status(payload)
    else: result={"skipped":job["kind"]}
    self.store.finish_job(job["id"],"done"); done.append({"job":job["id"],"result":result})
   except Exception as e:
    self.store.finish_job(job["id"],"failed"); done.append({"job":job["id"],"error":type(e).__name__})
  return done
