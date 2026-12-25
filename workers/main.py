import time
from database.store import Store
from workers.worker import Worker
if __name__=="__main__":
 w=Worker(Store())
 while True: w.run_once(); time.sleep(5)
