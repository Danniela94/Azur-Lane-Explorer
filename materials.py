"""Resolve Unity renderer slots by serialized file and object ID."""
import re
import UnityPy


def ref(obj, ptr):
    file = obj.assets_file
    return (file.externals[ptr.file_id-1].name if ptr.file_id else file.name, ptr.path_id)


def resolve(path, env, rows, local_file, cache, errors, override=None):
    base, _, variant = path.rpartition('/res/')
    island = re.fullmatch(r'(island/character/[^/]+)/([^/]+)/(?:model/fbx_char_[^/]+_fbx|prefab/pre_char_[^/]+)', path)
    if re.fullmatch(r'island/character/\d+/prefab/pre_char_\w+',path):
        prefab=path
        sources=[]
    elif island:
        root, outfit = island.groups()
        folder = root+'/'+outfit
        prefab = folder+'/prefab/pre_char_'+outfit
        sources = [folder+'/texture', root+'/expression/texture']
        sources += [p for p in rows if p.startswith(folder+'/material/')]
        # Island outfits often reference the base avatar's face and hair by external file ID.
        default=root+'/'+root.rsplit('/',1)[1]+'_00'
        if default!=folder:
            sources.append(default+'/texture')
            sources.extend(p for p in rows if p.startswith(default+'/material/'))
    elif base.startswith('dorm3d/character/') and '/' not in variant:
        prefab = base+'/prefabs/'+{'tianlangxing_towel':'pre_char_tianlangxing_db_towel_mod',
                 'zhihuiguan_body':'pre_char_zhihuiguan_body_new_mod',
                 'zhihuiguan_classic':'pre_char_zhihuiguan_hand_mod'}.get(variant,variant)
        sources = [base+'/expression',base+'/res/'+base.split('/')[-1].removesuffix('_db')+'_noshoes',
                   'dorm3d/character/common/res/common']
        if variant=='ankeleiqi_stock':
            sources.append(base+'/res/ankeleiqi_swim')
    else:
        return {}
    prefab=override or prefab
    if prefab not in rows or not local_file(prefab):
        return {}
    objects = {}
    def register(bundle, source):
        for o in bundle.objects:
            if o.type.name in ('Material','Texture2D','Mesh'):
                objects[o.assets_file.name,o.path_id] = (o,rows[source][1])
    register(env,path)
    mesh_ids = set(objects)
    slots, filters = {}, {}
    renderers = []
    pref = UnityPy.load(local_file(prefab).read_bytes())
    for o in pref.objects:
        if o.type.name=='MeshFilter':
            r=o.read()
            filters[r.m_GameObject.path_id]=ref(o,r.m_Mesh)
        elif o.type.name in ('MeshRenderer','SkinnedMeshRenderer'):
            renderers.append((o,o.read()))
    for o,r in renderers:
        mesh=ref(o,r.m_Mesh) if hasattr(r,'m_Mesh') else filters.get(r.m_GameObject.path_id)
        if mesh in mesh_ids:
            slots[mesh[1]]=(r.m_Enabled and r.m_GameObject.read().m_IsActive,
                            [ref(o,m) for m in r.m_Materials])
    if not slots:
        return {}
    for p in sources:
        if p!=path and p in rows and local_file(p):
            register(UnityPy.load(local_file(p).read_bytes()),p)
    if island:
        # Follow external references across sibling outfits, including recolors.
        needed=set()
        for _,refs in slots.values():
            for key in refs:
                if key not in objects:continue
                obj=objects[key][0]
                for _,slot in obj.read().m_SavedProperties.m_TexEnvs:
                    if slot.m_Texture.path_id:needed.add(ref(obj,slot.m_Texture))
        for candidate in rows:
            if not needed.difference(objects):break
            if candidate not in sources and candidate.startswith(root+'/') and candidate.endswith('/texture') and local_file(candidate):
                register(UnityPy.load(local_file(candidate).read_bytes()),candidate)
    cache.mkdir(exist_ok=True)
    def image_file(tex,version):
        filename=f'{version}_{tex.path_id}.png'
        image=tex.read()
        if not (cache/filename).exists():
            tmp=cache/(filename+'.tmp')
            image.image.save(tmp,format='PNG',compress_level=1)
            tmp.replace(cache/filename)
        return dict(texture=image.m_Name,url='/textures/'+filename)

    def texture(o,slot):
        if not slot or ref(o,slot.m_Texture) not in objects:
            return None
        return image_file(*objects[ref(o,slot.m_Texture)])

    def material(key):
        if key not in objects:
            errors.append('Material externo sin resolver · '+str(key[1]))
            return None
        o,_=objects[key]
        mat=o.read()
        props=mat.m_SavedProperties
        maps=dict(props.m_TexEnvs)
        main=maps.get('_BaseMap') or maps.get('_MainTex')
        diffuse=texture(o,main)
        if 'face_cheek' in mat.m_Name or not diffuse:
            for tex,version in objects.values():
                if tex.type.name!='Texture2D':continue
                if (tex.peek_name()==mat.m_Name or ('face_cheek' in mat.m_Name and tex.peek_name()=='tex_0'
                        and version==rows.get(base+'/expression',(0,''))[1])):
                    diffuse=image_file(tex,version)
                    break
        if not diffuse and island and mat.m_Name.endswith('_face'):
            # Some prefabs keep a stale shader reference but ship the original face diffuse.
            for outfit_key in (outfit,root.rsplit('/',1)[1]+'_00'):
                name='tex_char_'+outfit_key+'_face_diff'
                source=root+'/'+outfit_key+'/texture'
                version=rows.get(source,(0,None))[1]
                match=next(((tex,v) for tex,v in objects.values() if v==version
                            and tex.type.name=='Texture2D' and tex.peek_name()==name),None)
                if match:
                    diffuse=image_file(*match)
                    break
        if not diffuse:
            errors.append('Sin mapa base · '+mat.m_Name)
            return None
        floats=dict(props.m_Floats)
        aux={}
        if floats.get('_RampEnable',1):
            aux['ramp']=texture(o,maps.get('_RampMap'))
        aux['ilm']=texture(o,maps.get('_ILMMap'))
        if floats.get('_StockingEnable') and maps.get('_StockingMap'):
            layer=texture(o,maps['_StockingMap'])
            if layer and layer!=diffuse:
                aux['layer']=layer
                aux['mask']=texture(o,maps.get('_StockingMaskMap'))
        color=dict(props.m_Colors).get('_BaseColor')
        return dict(name=mat.m_Name,**diffuse,aux={k:v for k,v in aux.items() if v},
                    thickness=floats.get('_StockingThickness',1),
                    color=[color.r,color.g,color.b,color.a] if color else [1]*4,
                    offset=[main.m_Offset.x,main.m_Offset.y] if main else [0,0],repeat=[main.m_Scale.x,main.m_Scale.y] if main else [1,1],
                    cutoff=dict(props.m_Floats).get('_Cutoff',0.5),queue=mat.m_CustomRenderQueue)
    result={}
    for mesh,(active,refs) in slots.items():
        try:
            result[mesh]=dict(active=active,slots=[material(key) for key in refs])
        except Exception as exc:
            errors.append(f'Material · {str(exc)[:150]}')
    return result
