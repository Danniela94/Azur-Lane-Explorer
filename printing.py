"""Build Z-up STL files from already deformed triangles in the local viewer."""
import re
from datetime import datetime
import numpy as np
import trimesh
from scipy import ndimage as ndi
from skimage.measure import marching_cubes


def solid(tris):
    # Sample the actual surface before sealing narrow seams. Bound RAM for wide poses.
    extent=np.ptp(tris.reshape(-1,3),axis=0)
    step=max(extent.max()/480,(np.prod(extent)/32_000_000)**(1/3))
    grid=np.zeros(np.ceil(extent/step).astype(int)+13,dtype=bool)
    points=(tris-tris.min(axis=(0,1)))/step+6
    # Bisect the longest edge without exploding the triangle count on thin hair strips.
    stack=[points]
    total=0
    while stack:
        faces=stack.pop()
        total+=len(faces)
        if total>35_000_000:
            raise ValueError('Superficie demasiado compleja. Usa la opción original.')
        if len(faces)>160000:
            stack.extend(np.array_split(faces,2))
            continue
        edges=faces-np.roll(faces,-1,axis=1)
        lengths=np.einsum('ijk,ijk->ij',edges,edges)
        keep=lengths.max(axis=1)>0.8
        samples=np.rint(faces[~keep].reshape(-1,3)).astype(np.int32)
        grid[tuple(samples.T)]=True
        if not keep.any():continue
        idx=np.where(keep)[0]
        i=lengths[idx].argmax(axis=1)
        a,b,c=(faces[idx,(i+k)%3] for k in range(3))
        mid=(a+b)*.5
        stack.extend([np.stack((a,mid,c),axis=1),np.stack((mid,b,c),axis=1)])
    # Thicken zero-width clothing and hair. Reconstruct the outer boundary.
    grid=ndi.binary_dilation(grid)
    grid=ndi.binary_closing(grid,iterations=2)
    grid=ndi.binary_fill_holes(grid)
    field=ndi.gaussian_filter(grid.astype(np.float32),.78)
    vertices,faces,_,_=marching_cubes(field,.5,allow_degenerate=False,gradient_direction='ascent')
    return trimesh.Trimesh(vertices,faces,process=False)


def export(raw,mode,height,label,folder):
    if mode not in ('solid','raw') or not 20<=height<=1000 or not len(raw) or len(raw)%36:
        raise ValueError('Datos de impresión no válidos')
    tris=np.frombuffer(raw,dtype='<f4').reshape(-1,3,3)
    if not np.isfinite(tris).all() or np.abs(tris).max()>100 or np.ptp(tris[:,:,2])<1e-5:
        raise ValueError('Coordenadas de la pose no válidas')
    if mode=='solid':
        mesh=solid(tris)
    else:
        mesh=trimesh.Trimesh(tris.reshape(-1,3),np.arange(tris.size//3).reshape(-1,3))
    mesh.apply_scale(height/mesh.extents[2])
    mesh.apply_translation([-mesh.bounds[:,0].mean(),-mesh.bounds[:,1].mean(),-mesh.bounds[0,2]])
    if mesh.volume<0:mesh.invert()
    closed=bool(mesh.is_watertight and mesh.is_winding_consistent)
    if mode=='solid' and not closed:
        raise ValueError('No se pudo cerrar la superficie. Prueba otro fotograma o la superficie original.')
    folder.mkdir(exist_ok=True)
    safe=re.sub('[^a-zA-Z0-9_-]','_',label)[:70]
    name=f'{safe}_{mode}_{height}mm_{datetime.now():%Y%m%d_%H%M%S_%f}.stl'
    with (folder/name).open('xb') as f:
        f.write(mesh.export(file_type='stl'))
    return dict(name=name,closed=closed,triangles=len(mesh.faces),parts=int(mesh.body_count),
                dimensions=mesh.extents.round(2).tolist())
