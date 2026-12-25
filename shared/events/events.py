from dataclasses import dataclass,field
import time,uuid
@dataclass
class Event:
 type:str; payload:dict; id:str=field(default_factory=lambda:uuid.uuid4().hex); ts:float=field(default_factory=time.time)
