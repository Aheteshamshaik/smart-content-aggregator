import faulthandler
import threading
import sys
import time

faulthandler.enable()

def dump():
    print("5 SECONDS PASSED: Dumping traceback...", flush=True)
    faulthandler.dump_traceback(sys.stderr)
    import os
    os._exit(1)

t = threading.Timer(5.0, dump)
t.daemon = True
t.start()

print("Importing app...", flush=True)
import app
print("Import successful!", flush=True)
import os
os._exit(0)
