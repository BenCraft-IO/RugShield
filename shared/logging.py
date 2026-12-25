import json,logging,re
SECRET=re.compile(r"(seed|mnemonic|private[_ ]?key|password|otp|token|secret)\s*[:=]\s*\S+",re.I)
def redact(s): return SECRET.sub(r"\1=[REDACTED]",str(s))
class JsonFormatter(logging.Formatter):
 def format(self,r): return json.dumps({"level":r.levelname,"logger":r.name,"msg":redact(r.getMessage())})
def get_logger(name="rugshield"):
 l=logging.getLogger(name)
 if not l.handlers:
  h=logging.StreamHandler();h.setFormatter(JsonFormatter());l.addHandler(h);l.setLevel(logging.INFO)
 return l
