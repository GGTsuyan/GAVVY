"""Download every photo/video of a public iCloud shared album at the largest published derivative."""
import json,sys,os,urllib.request,urllib.parse,concurrent.futures as cf,hashlib,re,collections,time
token,root=sys.argv[1],sys.argv[2]
base=f"https://p118-sharedstreams.icloud.com/{token}/sharedstreams/"
def post(ep,body):
    for k in range(5):
        try:
            r=urllib.request.Request(base+ep,json.dumps(body).encode(),{'Content-Type':'text/plain','Origin':'https://www.icloud.com'})
            return json.load(urllib.request.urlopen(r,timeout=60))
        except Exception as e: err=e; time.sleep(2**k)
    raise err
ws=post('webstream',{"streamCtag":None}); photos=ws['photos']
json.dump(ws,open(f'{root}/analysis/media_inventory/webstream.json','w'),indent=1)
seen={};items=[]
for p in photos:
    d={k:v for k,v in p['derivatives'].items() if k!='PosterFrame'}
    if not d: print('no derivative',p['photoGuid']); continue
    k,b=max(d.items(),key=lambda kv:int(kv[1]['fileSize']))
    if b['checksum'] in seen: print('dup',p['photoGuid']); continue
    seen[b['checksum']]=1
    items.append(dict(guid=p['photoGuid'],type=p.get('mediaAssetType','photo'),checksum=b['checksum'],size=int(b['fileSize']),w=int(b['width']),h=int(b['height']),deriv=k,date=p['dateCreated'],batch=p['batchDateCreated'],by=p.get('contributorFullName'),caption=p.get('caption','')))
print(len(photos),'entries',collections.Counter(i['type'] for i in items),sum(i['size'] for i in items)/1e9,'GB',flush=True)
def get(it,url):
    name=os.path.basename(urllib.parse.unquote_plus(urllib.parse.urlparse(url).path)); name=re.sub(r'[^\w.\- ()]','_',name)
    it['original_name']=name
    dst=f"{root}/assets/original/{'videos' if it['type']=='video' else 'photos'}/{it['date'][:10]}_{it['guid'][:8]}_{name}"
    it['file']=os.path.relpath(dst,root)
    if os.path.exists(dst) and os.path.getsize(dst)==it['size']: return 'have'
    for k in range(4):
        try:
            with urllib.request.urlopen(url,timeout=120) as r,open(dst+'.part','wb') as f:
                while c:=r.read(1<<20): f.write(c)
            if os.path.getsize(dst+'.part')!=it['size']: raise IOError('size')
            os.rename(dst+'.part',dst); return 'ok'
        except Exception as e: err=e; time.sleep(2**k)
    return f'FAIL {err}'
res=collections.Counter()
with cf.ThreadPoolExecutor(16) as ex:
    for i in range(0,len(items),40):
        ch=items[i:i+40]
        u=post('webasseturls',{"photoGuids":[c['guid'] for c in ch]})['items']
        fs=[]
        for c in ch:
            a=u.get(c['checksum'])
            if not a: res['nourl']+=1; print('nourl',c['guid']); continue
            fs.append(ex.submit(get,c,'https://'+a['url_location']+a['url_path']))
        for f in fs:
            r=f.result(); res[r.split()[0]]+=1
            if r.startswith('FAIL'): print(r)
        print(i+len(ch),dict(res),flush=True)
        json.dump(items,open(f'{root}/analysis/media_inventory/items.json','w'),indent=1)
print('DONE',dict(res))
