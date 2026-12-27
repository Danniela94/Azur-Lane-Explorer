import csv, hashlib, subprocess, tarfile, time
from pathlib import Path

dest = Path(r'D:\compartida\azurlaneobb')
base = '/sdcard/Android/data/com.YoStarEN.AzurLane/files/'
dest.mkdir(exist_ok=True)
rows = {}
for name in ('hashes-dorm.csv','hashes-map.csv'):
    content = subprocess.check_output(['adb','exec-out','cat',base+name])
    for p,s,k in csv.reader(content.decode('utf-8-sig').splitlines()):
        if not p.startswith(('dorm3d/','island/')) or any(c in p for c in '\\:') or '..' in p:
            raise ValueError(p)
        rows[p] = (int(s),k)
    f = dest/name
    if not f.exists():
        with f.open('xb') as out:
            out.write(content)
    elif f.read_bytes()!=content:
        raise ValueError('Índice existente diferente')
print(len(rows),sum(s for s,k in rows.values()),flush=True)
start = last = time.monotonic()
total = 0
seen = set()
with subprocess.Popen(['adb','exec-out','tar','-C',base+'AssetBundles','-cf','-','dorm3d','island'],stdout=subprocess.PIPE) as proc:
    with tarfile.open(fileobj=proc.stdout,mode='r|',bufsize=262144) as tar:
        for obj in tar:
            if not obj.isfile() or obj.name not in rows:
                continue
            size,key = rows[obj.name]
            f = dest/'AssetBundles'/obj.name
            if not f.resolve().is_relative_to(dest.resolve()):
                raise ValueError(f)
            f.parent.mkdir(parents=True,exist_ok=True)
            if not f.exists():
                tmp = f.with_name(f.name+'.partial')
                h = hashlib.md5()
                with tmp.open('xb') as out, tar.extractfile(obj) as src:
                    while chunk:=src.read(262144):
                        out.write(chunk)
                        h.update(chunk)
                if obj.size!=size or h.hexdigest()!=key:
                    print('Revisar',obj.name,flush=True)
                    continue
                tmp.rename(f)
            else:
                with f.open('rb') as src:
                    if hashlib.file_digest(src,'md5').hexdigest()!=key:
                        raise ValueError(f)
            seen.add(obj.name)
            total+=size
            if time.monotonic()-last>15:
                last=time.monotonic()
                print(len(seen),round(total/1e6),'MB',round(last-start),'s',flush=True)
    proc.stdout.read()
    if proc.wait():
        raise RuntimeError('ADB')
print('Verificados',len(seen),total,'faltan',len(rows)-len(seen),list(rows.keys()-seen)[:10])
