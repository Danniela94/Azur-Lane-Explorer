import hashlib, os, socket, urllib.request
import csv, json, re, subprocess, threading, traceback, webbrowser, sys
from collections import Counter
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import UnityPy
import motion
import facial
import library
import expansion
from materials import resolve
from UnityPy.helpers.MeshHelper import MeshHandler

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / 'cache'
def library_directory():
    if expansion.STATE.is_file():
        selected = Path(json.loads(expansion.STATE.read_bytes()))
        if selected.is_file():
            return selected.parent
    return ROOT / 'biblioteca'

LIBRARY = library_directory()
INSTANCE = hashlib.sha256(os.path.normcase(str(ROOT)).encode()).hexdigest()
CACHE.mkdir(exist_ok=True)
BASE = '/sdcard/Android/data/com.YoStarEN.AzurLane/files/'
PORT = 18746
HOST = f'127.0.0.1:{PORT}'
# Los paquetes indican 0.0.0. La versión de lectura es provisional.
UnityPy.config.FALLBACK_UNITY_VERSION = '2022.3.0f1'
lock = threading.Lock()

def adb(*args):
    proc = subprocess.run(['adb', *args], capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
    if proc.returncode:
        raise RuntimeError(proc.stderr.decode(errors='replace')[:300] or 'ADB no disponible')
    return proc.stdout.decode().strip()

def catalog(download=False, directory=CACHE):
    rows = {}
    for group, prefix in [('dorm','dorm3d/'), ('map','island/')]:
        name = f'hashes-{group}.csv'
        path = directory / name
        source = path
        if download:
            source = path.with_suffix('.tmp')
            adb('pull', BASE+name, str(source))
        if not source.exists():
            continue
        with source.open(encoding='utf-8-sig') as f:
            for p, size, key in csv.reader(f):
                if not p.startswith(prefix) or '..' in p or '\\' in p or ':' in p or not re.fullmatch('[a-f0-9]{32}',key):
                    raise ValueError('Entrada inesperada en el índice')
                rows[p] = (int(size),key)
        if download:
            source.replace(path)
    return rows

local_rows = catalog(directory=LIBRARY)
rows = local_rows or catalog()
clip_lookup={}

def local_file(p):
    if p not in local_rows or local_rows[p] != rows[p]:
        return None
    f = LIBRARY / 'AssetBundles' / p
    try:
        return f if f.stat().st_size == rows[p][0] else None
    except OSError:
        return None

def inspect(p):
    requested=p
    p=library.variants(local_rows).get(requested,p)
    size,key = rows[p]
    path = local_file(p) or CACHE / (key+'.bundle')
    if not path.exists() or path.stat().st_size != size:
        tmp = path.with_suffix('.part')
        adb('pull', BASE+'AssetBundles/'+p, str(tmp))
        if tmp.stat().st_size != size:
            raise ValueError('Tamaño distinto al índice. Actualiza el catálogo.')
        tmp.replace(path)
    # Los paquetes originales carecen de extensión.
    env = UnityPy.load(path.read_bytes())
    counts = Counter(o.type.name for o in env.objects)
    meshes, textures, materials, deps, errors = [], [], [], [], []
    bindings = {}
    rig,skins,clips=[],{},[]
    if counts['Mesh'] and '/character/' in p and local_file(p):
        try:
            bindings = resolve(p,env,rows,local_file,CACHE/'textures',errors,requested if requested!=p else None)
        except Exception as exc:
            errors.append('Materiales · '+str(exc)[:150])
    avatar=p in library.models(local_rows) and local_file(p)
    island=re.fullmatch(r'island/character/(\d+)/(?:[^/]+/)?(?:model/fbx_char_\w+_fbx|prefab/pre_char_\w+)',p)
    if island and counts['Mesh']:
        rig,skins=motion.skeleton(env)
        import island_motion
        clips=island_motion.compatible(p,key,rig,rows,local_file)
        clip_lookup.update((item['id'],item) for item in clips)
    if avatar:
        try:
            rig,skins=motion.skeleton(env,bindings)
            clips=library.compatible(requested,rig,local_rows,local_file,CACHE)
            clip_lookup.update((x['id'],x) for x in clips)
        except Exception as exc:
            errors.append('Esqueleto · '+str(exc)[:150])
    transforms, parents, owners = {}, {}, {}
    if '/character/' in p and counts['Mesh']:
        for o in env.objects:
            try:
                if o.type.name == 'Transform':
                    t = o.read()
                    transforms[t.m_GameObject.path_id] = o.path_id
                    pos, rot, scale = t.m_LocalPosition, t.m_LocalRotation, t.m_LocalScale
                    parents[o.path_id] = (t.m_Father.path_id, [
                        [pos.x,pos.y,pos.z], [rot.x,rot.y,rot.z,rot.w], [scale.x,scale.y,scale.z]])
                elif o.type.name in ('SkinnedMeshRenderer','MeshFilter'):
                    r = o.read()
                    if not r.m_Mesh.file_id:
                        owners[r.m_Mesh.path_id] = r.m_GameObject.path_id
            except Exception as exc:
                errors.append(str(exc)[:120])
    bone_indices={node:i for i,node in enumerate(parents)} if island else {}
    for obj in env.objects:
        kind = obj.type.name
        if kind not in ('Mesh','Texture2D','Material','AssetBundle'):
            continue
        try:
            m = obj.read()
            if kind == 'Mesh':
                if avatar and bindings and obj.path_id not in bindings:continue
                h = MeshHandler(m)
                h.process()
                groups = h.get_triangles()
                indices = [i for group in groups for tri in group for i in tri]
                if indices:
                    chain = []
                    node = transforms.get(owners.get(obj.path_id))
                    attachment=bone_indices.get(node)
                    while node in parents and len(chain)<128:
                        node, local = parents[node]
                        chain.append(local)
                    meshes.append(dict(name=m.m_Name, pos=h.m_Vertices, idx=indices, chain=chain,attachment=attachment,
                                       shapes=facial.shapes(m) if rig and m.m_Name=='face' else [],
                                       skin=motion.skin(m,h,skins.get(obj.path_id)),
                                       uv=[v[:2] for v in (h.m_UV0 or [])] if bindings else [],
                                       normals=h.m_Normals if bindings else None,
                                       sizes=[len(g)*3 for g in groups],binding=bindings.get(obj.path_id),
                                       bones=len(m.m_BindPose or []), parts=len(groups)))
            elif kind == 'Texture2D':
                textures.append(f'{m.m_Name} · {m.m_Width} × {m.m_Height}')
            elif kind == 'Material':
                materials.append(m.m_Name)
            else:
                deps.extend(m.m_Dependencies or [])
        except Exception as exc:
            errors.append(f'{kind} · {str(exc)[:150]}')
    if not counts:
        raise ValueError('El lector no detectó objetos Unity en este paquete.')
    expressions={}
    if rig and (source:=local_file(library.base(p)+'res/common/ani_face')):
        expressions=facial.expressions(source)
    return dict(counts=counts, meshes=meshes, textures=textures, materials=materials, deps=deps, errors=errors,rig=rig,clips=clips,expressions=expressions)

def available_media(name):
    directory=CACHE/'gallery'/'media'
    data=json.loads((directory/name).read_bytes())
    folders={p.name for p in directory.iterdir() if p.is_dir()}
    if name=='catalog.json':
        for entries in data.values():
            for key, resources in list(entries.items()):
                available={k:v for k,v in resources.items() if v in folders}
                if available:
                    entries[key]=available
                else:
                    del entries[key]
    else:
        for entry in data.values():
            entry['images']={k:v for k,v in entry.get('images',{}).items() if k in folders}
            if entry.get('card') and not (directory/entry['card']).is_file():
                entry.pop('card')
    return data

class LocalServer(ThreadingHTTPServer):
    # SO_REUSEADDR on Windows lets two listeners bind the same address.
    allow_reuse_address = False

    def server_bind(self):
        if os.name == 'nt':
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if sys.stderr is not None:
            super().log_message(fmt,*args)

    def reply(self, status, data, mime='application/json'):
        if isinstance(data,bytes):
            payload=data
        else:
            payload=json.dumps(data,allow_nan=False,separators=(',',':')).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        from urllib.parse import urlsplit,unquote
        import mimetypes
        route=unquote(urlsplit(self.path).path)
        if route in ('/media/catalog.json','/media/island.json'):
            return self.reply(200,available_media(route.split('/')[-1]))
        if route=='/instance':
            return self.reply(200,INSTANCE)
        match=re.fullmatch(r'/obb/([a-f0-9]{20})/(\d+)/(info|thumb|\d+)(\.png)?',route)
        if match:
            archive=expansion.active
            if not archive or archive.token!=match[1]:return self.send_error(404)
            try:
                info=match[3]=='info'
                data=archive.preview(int(match[2]),None if info else (0 if match[3]=='thumb' else int(match[3])), 'png' if match[4] else match[3])
                return self.reply(200,data,'application/json' if info else ('image/png' if match[4] else 'image/webp'))
            except Exception as exc:return self.reply(400,dict(error=str(exc)[:250]))
        if route in ('/dock.js','/dock.css','/media.html'):
            f=ROOT/route[1:]
            return self.reply(200,f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
        if route.startswith(('/media/','/vendor/')):
            directory=CACHE/'gallery'/route.split('/')[1]
            f=(directory/route.split('/',2)[2]).resolve()
            if not f.is_relative_to(directory.resolve()) or not f.is_file():return self.send_error(404)
            return self.reply(200,f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
        if self.path=='/print.js':
            return self.reply(200,(ROOT/'print.js').read_bytes(),'text/javascript')
        result=re.fullmatch(r'/exports/([A-Za-z0-9_-]+\.stl)',self.path)
        if result and (ROOT/'exports'/result[1]).is_file():
            return self.reply(200,(ROOT/'exports'/result[1]).read_bytes(),'model/stl')
        if self.path=='/face.js':
            return self.reply(200,(ROOT/'face.js').read_bytes(),'text/javascript')
        match=re.fullmatch(r'/textures/([a-f0-9]{32}_-?\d+\.png)',self.path)
        if match:
            file=CACHE/'textures'/match[1]
            if file.is_file():
                return self.reply(200,file.read_bytes(),'image/png')
            return self.send_error(404)
        files={'/':('index.html','text/html'),'/app.js':('app.js','text/javascript'),'/motion.js':('motion.js','text/javascript'),
               '/three.min.js':('three.min.js','text/javascript')}
        if self.path not in files:
            return self.send_error(404)
        name,mime=files[self.path]
        self.reply(200,(ROOT/name).read_bytes(),mime)

    def do_POST(self):
        global rows, local_rows, LIBRARY
        if self.headers.get('Host')!=HOST or self.headers.get('X-Explorer')!='local':
            return self.send_error(403)
        try:
            with lock:
                if self.path=='/obb-current':
                    result=expansion.current()
                elif self.path=='/obb-select':
                    from tkinter import Tk, filedialog
                    window=Tk();window.withdraw();window.attributes('-topmost',True)
                    try:path=filedialog.askopenfilename(parent=window,title='Validar expansión de Azur Lane',filetypes=[('Expansión Android','*.obb')])
                    finally:window.destroy()
                    result=expansion.select(path) if path else expansion.current()
                    if path:
                        LIBRARY=library_directory()
                        local_rows=catalog(directory=LIBRARY)
                        rows=local_rows or catalog()
                elif self.path in ('/catalog','/refresh'):
                    local_rows=catalog(directory=LIBRARY)
                    device=''
                    if self.path=='/refresh':
                        try:
                            device=adb('shell','getprop','ro.product.model')
                            rows=catalog(True)
                        except (OSError,RuntimeError,subprocess.TimeoutExpired):
                            device=''
                            rows=local_rows or catalog()
                    else:
                        rows=local_rows
                    cached={x.stem for x in CACHE.glob('*.bundle')}
                    result=dict(device=device,library=bool(local_rows),avatars=library.models(local_rows)+list(library.variants(local_rows)),
                                items=[[p,s,k in cached or local_file(p) is not None] for p,(s,k) in rows.items()])
                elif self.path=='/print':
                    length=int(self.headers.get('Content-Length',0))
                    if not 0<length<=4_000_000:
                        return self.send_error(400)
                    import printing
                    result=printing.export(self.rfile.read(length),self.headers.get('X-Mode'),
                                           int(self.headers.get('X-Height','0')),self.headers.get('X-Name','pose'),ROOT/'exports')
                elif self.path=='/motion':
                    length=int(self.headers.get('Content-Length',0))
                    if not 0<length<=50:
                        return self.send_error(400)
                    item=clip_lookup[self.rfile.read(length).decode()]
                    result=motion.load(item,local_file)
                    result['layers']=[motion.load(x,local_file) for x in item.get('layers',[])]
                    result['name']=item['name']
                    result['scenes']=facial.matches(item,local_file)
                elif self.path=='/inspect':
                    length=int(self.headers.get('Content-Length',0))
                    if not 0<length<=2048:
                        return self.send_error(400)
                    result=inspect(self.rfile.read(length).decode())
                else:
                    return self.send_error(404)
            self.reply(200,result)
        except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError):
            pass
        except Exception as exc:
            traceback.print_exc()
            self.reply(400,dict(error=str(exc)[:350]))

def open_explorer(url):
    edge = Path(os.environ.get("ProgramFiles(x86)", "")) / "Microsoft/Edge/Application/msedge.exe"
    if edge.is_file():
        subprocess.Popen([str(edge), "--app=" + url])
    else:
        webbrowser.open(url)


if __name__=='__main__':
    if '--launch' in sys.argv:
        # Bind before opening the browser so two simultaneous launches cannot
        # claim the same port. Reuse only a server belonging to this checkout.
        for port in range(PORT, PORT+32):
            try:
                server=LocalServer(('127.0.0.1',port),Handler)
            except OSError:
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{port}/instance',timeout=1) as response:
                        if json.loads(response.read(256))==INSTANCE:
                            open_explorer(f'http://127.0.0.1:{port}/')
                            sys.exit(0)
                except (OSError,ValueError):
                    pass
                continue
            HOST=f'127.0.0.1:{port}'
            open_explorer('http://'+HOST+'/')
            break
        else:
            sys.exit('No hay un puerto local disponible.')
    else:
        server=LocalServer(('127.0.0.1',PORT),Handler)
        if '--open' in sys.argv:
            open_explorer('http://'+HOST)
    print('http://'+HOST,flush=True)
    server.serve_forever()
