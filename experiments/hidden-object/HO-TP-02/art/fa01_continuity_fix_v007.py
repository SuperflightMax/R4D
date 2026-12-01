"""FA-01 only: copy exactly 14 existing RGB pixels; never overwrite old files.
No ImageGen, artistic synthesis, filtering of the native final, or runtime work.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,hashlib,datetime
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art')
REPO=Path(__file__).parent
OUT=ART/'v007'
BOX=(834,644,836,651);ROI=(650,560,980,815)
EXPECTED_M2='06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d'

def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def info(p,origin=None):
 p=Path(p);r={'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p)}
 if p.suffix.lower()=='.png':
  im=Image.open(p);r.update(size=list(im.size),mode=im.mode)
 if origin is not None:r['origin']=list(origin)
 return r
def write_new(p,obj):
 with Path(p).open('x',encoding='utf-8') as f:json.dump(obj,f,ensure_ascii=False,indent=2)
def save(im,name):
 p=OUT/name
 if p.exists():raise FileExistsError(p)
 im.save(p)

assert sha(ART/'art_handoff_manifest_v002.json')==EXPECTED_M2
assert not OUT.exists()
# All existing art/repository-art files are frozen; only new names are written.
prior=[p for root in [ART,REPO] for p in sorted(root.rglob('*')) if p.is_file()]
frozen={str(p):sha(p) for p in prior}
OUT.mkdir()
write_new(OUT/'fa01_frozen_inputs_sha256_v007.json',frozen)
m2=json.loads((ART/'art_handoff_manifest_v002.json').read_text(encoding='utf-8'))
original=Path(m2['source']['path'])
oldpath=ART/'v006/state_both_removed_v006.png'
apath=ART/'v003/state_A_removed_v003.png'
assert sha(oldpath)==m2['common_final']['image']['sha256']
assert sha(apath)==m2['states']['a_removed']['image']['sha256']
src=np.array(Image.open(original).convert('RGB'))
old=np.array(Image.open(oldpath).convert('RGB'))
ar=np.array(Image.open(apath).convert('RGB'))
assert src.shape==old.shape==ar.shape==(941,1672,3)
new=old.copy()
new[644:651,834:836]=ar[644:651,834:836]
diff=np.any(new!=old,axis=2)
expected=np.zeros((941,1672),bool);expected[644:651,834:836]=True
assert int(diff.sum())==14 and np.array_equal(diff,expected)
assert np.array_equal(new[644:651,834:836],ar[644:651,834:836])
assert np.array_equal(new[~expected],old[~expected])
save(Image.fromarray(new,'RGB'),'state_both_removed_v007.png')
save(Image.fromarray(new).crop(ROI),'state_both_removed_roi_native_v007.png')
save(Image.fromarray(ar[644:651,834:836]),'fa01_existing_RGB_patch_2x7_v007.png')
save(Image.fromarray(expected.astype('uint8')*255,'L'),'fa01_exact_14px_support_L_v007.png')

paths={s:Path(v['image']['path']) for s,v in m2['states'].items()}
paths['both_removed']=OUT/'state_both_removed_v007.png'
states={k:np.array(Image.open(p).convert('RGB')) for k,p in paths.items()}
inside_roi=np.zeros(diff.shape,bool);inside_roi[560:815,650:980]=True
state_checks={}
for name,im in states.items():
 d=np.any(im!=src,axis=2);ys,xs=np.where(d)
 assert not d[~inside_roi].any()
 state_checks[name]={'changed_vs_source':int(d.sum()),'outside_roi':0,'bbox_xyxy':None if not d.any() else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]}
fixed=np.array(Image.open(ART/'v003/fixed_rim_linen_protection_native_v003.png'))>0
assert np.array_equal(new[595:703,755:917][fixed],src[595:703,755:917][fixed])

# Regenerate all four exact edge identities/supports for the new common endpoint.
edges=[]
for edge in m2['transitions']:
 s,t=edge['from'],edge['to'];d=np.any(states[s]!=states[t],axis=2)
 ys,xs=np.where(d);box=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
 fn=f'transition_{s}_to_{t}_changed_L_v007.png'
 save(Image.fromarray(d.astype('uint8')*255,'L'),fn)
 e={**edge,'changed_pixels':int(d.sum()),'bbox_xyxy':box,'changed_mask':info(OUT/fn,(0,0)),'source_image_sha256':sha(paths[s]),'destination_image_sha256':sha(paths[t])}
 edges.append(e)
 end=states[s].copy();end[d]=states[t][d];assert np.array_equal(end,states[t])
 midpoint=states[s].copy();midpoint[d]=np.rint((states[s][d].astype(float)+states[t][d])/2).astype('uint8')
 assert np.array_equal(midpoint[~d],states[s][~d])

# Verify inherited object geometry and true newly visible B are unchanged.
for state,v in m2['states'].items():
 for obj,mask in v['visible_hit_masks'].items():
  if mask is not None:assert sha(mask['path'])==mask['sha256']
reveal=Path(m2['B_reveal']['newly_visible_mask']['path'])
assert sha(reveal)==m2['B_reveal']['newly_visible_mask']['sha256']
assert int((np.array(Image.open(reveal))>=128).sum())==20

# Exact native context (1:1) and diagnostic nearest-neighbor crop.
sheet=Image.new('RGB',(990,281),(24,24,24));draw=ImageDraw.Draw(sheet)
for i,(label,im) in enumerate([('a_removed v003',ar),('old final v006',old),('FA-01 final v007',new)]):
 draw.text((i*330+6,6),label,fill='white')
 sheet.paste(Image.fromarray(im).crop(ROI),(i*330,26))
save(sheet,'fa01_context_triptych_native_v007.png')
zoom_box=(828,638,842,655);z=28;w=392;h=476
detail=Image.new('RGB',(w*3,3*(h+26)),(24,24,24));draw=ImageDraw.Draw(detail)
# Each row: unmarked observed raster; same raster with exact FA-01 box; delta.
for row,(label,im) in enumerate([('a_removed v003 / existing interior',ar),('old final v006',old),('FA-01 final v007',new)]):
 y=row*(h+26);draw.text((6,y+6),label+' x828..842/y638..655, nearest 28x',fill='white')
 crop=Image.fromarray(im).crop(zoom_box).resize((w,h),Image.Resampling.NEAREST)
 detail.paste(crop,(0,y+26));marked=crop.copy();md=ImageDraw.Draw(marked)
 md.rectangle(((834-828)*z,(644-638)*z,(836-828)*z-1,(651-638)*z-1),outline=(255,0,200),width=2)
 detail.paste(marked,(w,y+26))
 delta=np.abs(im.astype('int16')-ar.astype('int16')).max(axis=2)
 delta=np.clip(delta*12,0,255).astype('uint8')
 detail.paste(Image.fromarray(delta).convert('RGB').crop(zoom_box).resize((w,h),Image.Resampling.NEAREST),(2*w,y+26))
save(detail,'fa01_junction_triptych_28x_v007.png')

# Static desktop fit only; no browser/monitor/runtime claim.
for label,im in [('old_v006',old),('new_v007',new)]:
 fit=Image.fromarray(im).resize((1919,1080),Image.Resampling.LANCZOS)
 desktop=Image.new('RGB',(1920,1080),(0,0,0));desktop.paste(fit,(0,0))
 save(desktop,f'fa01_{label}_desktop_fit_1920x1080.png')

assert all(sha(p)==h for p,h in frozen.items())
maxdelta=int(np.abs(new.astype('int16')-old.astype('int16'))[expected].max())
checks={'correction_box_xyxy':list(BOX),'changed_vs_v006':14,'only_exact_requested_pixels_changed':True,'outside_requested_box_changed':0,'corrected_strip_matches_a_removed':True,'max_channel_delta_vs_v006':maxdelta,'all_state_outside_roi_changes':0,'fixed_rim_linen_changed':0,'four_hit_masks_unchanged':True,'new_B_mask_unchanged_pixels':20,'all_prior_files_unchanged':True,'prior_files_verified':len(frozen),'common_final':info(paths['both_removed'],(0,0)),'state_checks':state_checks,'transitions':edges,'imagegen_calls_additional':0,'imagegen_calls_total_HO_TP_02':3,'offline_only':True,'no_runtime_clicks_or_independent_QA':True}
write_new(OUT/'fa01_verification_v007.json',checks)
print(json.dumps(checks,ensure_ascii=False,indent=2))
