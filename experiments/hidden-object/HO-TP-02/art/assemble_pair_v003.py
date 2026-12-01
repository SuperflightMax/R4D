"""Register ImageGen rasters, then composite bounded source-coordinate states.
All new pictorial pixels come from the two preserved ImageGen raw files.
Masks and original-pixel protection are technical geometry, not drawn artwork.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
import cv2,numpy as np,json,hashlib

BASE=Path(r'K:\Agents\R4D\Review\HO-TP-02\art\v001')
ROOT=Path(r'K:\Agents\R4D\Review\HO-TP-02\art\v003')
ROOT.mkdir(parents=True,exist_ok=True)
REPO=Path(__file__).parent
SRC=BASE/'original_C2_exact.png'
full=Image.open(SRC).convert('RGB'); src=np.array(full)
CROP=(755,595,917,703); ROI=(650,560,980,815)
target=Image.open(BASE/'pair_edit_target_6x_v001.png').convert('RGB')
tg=np.array(target); shape=(972,648)
polys={'A':[(830,641),(833,640),(839,640),(845,642),(850,644),(853,647),(856,649),(859,652),(860,654),(845,654),(837,653),(830,652),(825,651),(823,650),(824,647),(827,644)],'B':[(778,633),(783,631),(790,629),(798,628),(807,628),(816,629),(823,632),(828,635),(832,638),(834,641),(834,644),(831,649),(826,652),(816,653),(807,652),(798,651),(789,647),(782,641)]}
stats={}

def put(im,path):
 if path.exists(): raise FileExistsError(path)
 im.save(path)

def contour(points,scale=8):
 m=Image.new('L',(162*scale,108*scale),0)
 ImageDraw.Draw(m).polygon([((x-755)*scale,(y-595)*scale) for x,y in points],fill=255)
 return m.resize((162,108),Image.Resampling.BOX)

# Shared foreground protection: approximate top of the FIXED braided front rim.
# Source pixels at/under this traced boundary are always copied from the source.
rim=[(779,641),(790,647),(800,650),(810,651),(821,652),(830,653),(840,654),(848,654),(857,653),(870,652),(890,651),(905,647)]
yy,xx=np.indices((108,162)); fx=xx+755; fy=yy+595
rim_y=np.interp(fx,[p[0] for p in rim],[p[1] for p in rim])
rim_protect=fy>=rim_y
# The linen's visible diagonal is never permitted to change.
linen_protect=fx < np.interp(fy,[630,640,650,660,670],[771,780,791,804,818])
fixed=Image.fromarray(((rim_protect|linen_protect)*255).astype('uint8'))
put(fixed,ROOT/'fixed_rim_linen_protection_native_v003.png')

sift=cv2.SIFT_create(nfeatures=5000)
outside=np.full((648,972),255,np.uint8)
cv2.rectangle(outside,((775-755)*6,(625-595)*6),((861-755)*6,(659-595)*6),0,-1)
kt,dt=sift.detectAndCompute(cv2.cvtColor(tg,cv2.COLOR_RGB2GRAY),outside)

for key,call in [('A','call01_A_removed'),('B','call02_B_removed')]:
 raw=Image.open(BASE/(call+'_raw.png')).convert('RGB')
 rr=np.array(raw.resize(shape,Image.Resampling.LANCZOS))
 kr,dr=sift.detectAndCompute(cv2.cvtColor(rr,cv2.COLOR_RGB2GRAY),outside)
 pairs=cv2.BFMatcher().knnMatch(dr,dt,k=2)
 good=[a for a,b in pairs if a.distance < .75*b.distance]
 if len(good)<12: raise RuntimeError(f'insufficient registration correspondences {key}: {len(good)}')
 p=np.float32([kr[m.queryIdx].pt for m in good])
 q=np.float32([kt[m.trainIdx].pt for m in good])
 matrix,inliers=cv2.estimateAffinePartial2D(p,q,method=cv2.RANSAC,ransacReprojThreshold=3,maxIters=10000,confidence=.999)
 if matrix is None: raise RuntimeError('registration failed')
 scale=float(np.linalg.norm(matrix[:,0])); angle=float(np.degrees(np.arctan2(matrix[1,0],matrix[0,0])))
 if not (.96<scale<1.04 and abs(angle)<2 and np.max(abs(matrix[:,2]))<25):
  raise RuntimeError(f'unsafe global registration {key}: {matrix}')
 registered=cv2.warpAffine(rr,matrix,shape,flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REFLECT_101)
 native=Image.fromarray(registered).resize((162,108),Image.Resampling.LANCZOS)
 put(Image.fromarray(registered),ROOT/f'{key}_registered_6x_v003.png')
 put(native,ROOT/f'{key}_registered_native_v003.png')
 alpha=np.array(contour(polys[key]))
 alpha[rim_protect|linen_protect]=0
 if key=='B':
  # Protect every source pixel of A, including its soft edge; the new background
  # may only meet its original silhouette from behind.
  a=np.array(contour(polys['A']))
  alpha[a>0]=0
 alpha[alpha<4]=0
 patch=np.array(native)
 orig=src[595:703,755:917]
 mix=np.rint(patch*(alpha[:,:,None]/255.)+orig*(1-alpha[:,:,None]/255.)).astype('uint8')
 out=src.copy();out[595:703,755:917]=mix
 state=Image.fromarray(out)
 put(Image.fromarray(alpha),ROOT/f'{key}_replacement_alpha_native_v003.png')
 af=np.zeros(src.shape[:2],np.uint8);af[595:703,755:917]=alpha
 put(Image.fromarray(af),ROOT/f'{key}_replacement_alpha_full_v003.png')
 rgba=np.dstack((patch,alpha))
 put(Image.fromarray(rgba,'RGBA'),ROOT/f'{key}_replacement_patch_native_v003.png')
 put(state,ROOT/f'state_{key}_removed_v003.png')
 put(state.crop(ROI),ROOT/f'state_{key}_removed_roi_native_v003.png')
 changed=np.any(out!=src,axis=2); ys,xs=np.where(changed)
 put(Image.fromarray((changed*255).astype('uint8')),ROOT/f'{key}_actual_changed_full_v003.png')
 sourceA=np.zeros(src.shape[:2],bool);sourceA[595:703,755:917]=np.array(contour(polys['A']))>0
 stats[key]={
  'source_polygons_full':polys,'raw_size':list(raw.size),'registration_raw_resize':list(shape),'registration_matrix':matrix.tolist(),
  'matches':len(good),'inliers':int(inliers.sum()),'scale':scale,'angle_deg':angle,
  'registration_median_error_6x_px':float(np.median(np.linalg.norm(cv2.transform(p[:,None,:],matrix)[:,0,:]-q,axis=1)[inliers.ravel()>0])),
  'changed_pixels':int(changed.sum()),'changed_bbox_xyxy':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],
  'changed_outside_ROI':int(changed[:560].sum()+changed[815:].sum()+changed[560:815,:650].sum()+changed[560:815,980:].sum()),
  'changed_outside_alpha':int((changed & (af==0)).sum()),
  'changed_source_A_protected_pixels':int((changed&sourceA).sum()) if key=='B' else None,
  'fixed_rim_linen_changed':int(np.any(mix!=orig,axis=2)[rim_protect|linen_protect].sum()),
  'meaning':'independent precomputed intermediate state; not a universal disjoint patch or final two-order package'
 }

# Diagnostic comparison only: source / A removed / B removed.
thumbs=[full.crop(CROP)]+[Image.open(ROOT/f'state_{k}_removed_v003.png').crop(CROP) for k in ['A','B']]
sheet=Image.new('RGB',(972,3*(648+28)),(25,25,25));d=ImageDraw.Draw(sheet)
for i,(label,im) in enumerate(zip(['SOURCE (6x)','A REMOVED / B REMAINS (6x)','B REMOVED / A REMAINS (6x)'],thumbs)):
 y=i*676; d.text((12,y+7),label,fill='white');sheet.paste(im.resize(shape,Image.Resampling.NEAREST),(0,y+28))
put(sheet,ROOT/'first_pair_comparison_6x_v003.png')
(ROOT/'assembly_metrics_v003.json').write_text(json.dumps(stats,indent=2),encoding='utf-8')
print(json.dumps(stats,indent=2))
