# Shared settings for the browser tests. Change the URL with PB_BASE, the screenshot folder with PB_OUT.
import os
BASE = os.environ.get('PB_BASE', 'http://localhost:8131/')
OUT = os.environ.get('PB_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'))
os.makedirs(OUT, exist_ok=True)
# software WebGL so the tests run on a machine without a GPU
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
# points the game at the local PeerJS server started by peer-server.js (instead of the public one)
PEER = "window.SW_PEER_OPTS={host:'127.0.0.1',port:9000,path:'/myapp',secure:false,config:{iceServers:[]}};"

def verdict(ok, label, errs=()):
    errs = [e for e in errs if 'GPU stall' not in e]
    good = bool(ok) and not errs
    print(('PASS  ' if good else 'FAIL  ') + label + ('' if not errs else '  | page errors: ' + ' ; '.join(errs[:5])))
    return good
