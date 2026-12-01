"""Keep already visible basket pixels consistent across state-dependent removal.
Reuse frozen intermediate pixels; call03 supplies the newly uncovered B area.
No pictorial synthesis is performed by this script.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import cv2,numpy as np,json
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art');MASKS=ART/'v005';OUT=ART/'v006';OUT.mkdir(exist_ok=False)
def save(im,name):
 p=OUT/name
 if p.exists():raise FileExistsError(p)
 im.save(p)
src=np.array(Image.open(ART/'v001/original_C2_exact.png').convert('RGB'))
ar=np.array(Image.open(ART/'v003/state_A_removed_v003.png').convert('RGB'))
br=np.array(Image.open(ART/'v003/state_B_removed_v003.png').convert('RGB'))
aa=np.array(Image.open(ART/'v003/A_replacement_alpha_native_v003.png'))
reveal=np.array(Image.open(MASKS/'B_newly_visible_only_L_v005.png'))[595:703,755:917]>0
# Full-strength reconstruction over the new bread edge; one-pixel AA collar.
distance=cv2.distanceTransform((~reveal).astype('uint8'),cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
r=np.clip(2.-distance,0.,1.)
xx=np.indices(aa.shape)[1]+755
r=np.maximum(r,np.clip((836.-xx)/2.,0.,1.))
r[aa==0]=0
fixed=np.array(Image.open(ART/'v003/fixed_rim_linen_protection_native_v003.png'))>0
r[fixed]=0
raw=np.array(Image.open(ART/'v004/both_removed_registered_native_v004.png').convert('RGB'))
final=br.copy()
local=final[595:703,755:917]
old=ar[595:703,755:917]
local[aa>0]=old[aa>0]
local[:]=np.rint(raw*r[:,:,None]+local*(1-r[:,:,None])).astype('uint8')
save(Image.fromarray(final),'state_both_removed_v006.png')
save(Image.fromarray(final).crop((650,560,980,815)),'state_both_removed_roi_native_v006.png')
save(Image.fromarray(np.rint(r*255).astype('uint8')),'revealed_B_restoration_alpha_native_v006.png')
save(Image.fromarray(np.dstack((raw,np.rint(r*255).astype('uint8')))),'revealed_B_restoration_patch_native_v006.png')

states={'both':src,'a_removed':ar,'b_removed':br,'both_removed':final}
roi=np.zeros(src.shape[:2],bool);roi[560:815,650:980]=True
checks={}
for name,im in states.items():
 diff=np.any(im!=src,axis=2);assert not diff[~roi].any()
 ys,xs=np.where(diff)
 checks[name]={'changed_vs_source':int(diff.sum()),'outside_roi':0,'bbox_xyxy':None if not diff.any() else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]}
assert not np.any(local!=src[595:703,755:917],axis=2)[fixed].any()
assert np.array_equal(local[(aa>0)&(r==0)],old[(aa>0)&(r==0)])

transitions=[]
for s,t,item in [('both','a_removed','A'),('both','b_removed','B'),('a_removed','both_removed','B'),('b_removed','both_removed','A')]:
 d=np.any(states[s]!=states[t],axis=2);ys,xs=np.where(d)
 box=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
 filename=f'transition_{s}_to_{t}_changed_L_v006.png'
 save(Image.fromarray(d.astype('uint8')*255),filename)
 transitions.append({'from':s,'to':t,'pickup':item,'changed_pixels':int(d.sum()),'bbox_xyxy':box,'changed_mask':str(OUT/filename),'origin':[0,0],'duration_hint_ms':200,'method':'blend only actual RGB difference support from source state to exact destination state; outside mask source pixels unchanged'})

# Separate final comparisons preserve all native pixels (nearest zoom).
sheet=Image.new('RGB',(972,700),(24,24,24));draw=ImageDraw.Draw(sheet)
for i,(name,im) in enumerate(states.items()):
 x=i%2*486;y=i//2*350;draw.text((x+8,y+6),name+' (3x native crop)',fill='white')
 sheet.paste(Image.fromarray(im).crop((755,595,917,703)).resize((486,324),Image.Resampling.NEAREST),(x,y+26))
save(sheet,'four_states_comparison_3x_v006.png')
detail=Image.new('RGB',(1020,4*434),(24,24,24));draw=ImageDraw.Draw(detail)
for i,(name,im) in enumerate(states.items()):
 y=i*434;draw.text((8,y+6),name+' x777..862/y626..660, 12x nearest',fill='white')
 detail.paste(Image.fromarray(im).crop((777,626,862,660)).resize((1020,408),Image.Resampling.NEAREST),(0,y+26))
save(detail,'four_states_edges_12x_v006.png')

# A's object-only input silhouette on both relevant pictures.
hit=np.array(Image.open(MASKS/'hit_both_A_L_v005.png'))>0
assert np.array_equal(src[hit],br[hit])
asheet=Image.new('RGB',(972,700),(24,24,24));draw=ImageDraw.Draw(asheet)
for i,(name,im) in enumerate([('both',src),('b_removed',br)]):
 y=i*350;draw.text((8,y+6),name+' A object-only hit overlay',fill='white')
 crop=im[595:703,755:917];overlay=crop.astype(float);hm=hit[595:703,755:917]
 overlay[hm]=.55*overlay[hm]+.45*np.array([255,80,180])
 asheet.paste(Image.fromarray(crop).resize((486,324),Image.Resampling.NEAREST),(0,y+26))
 asheet.paste(Image.fromarray(overlay.astype('uint8')).resize((486,324),Image.Resampling.NEAREST),(486,y+26))
save(asheet,'A_initial_and_after_B_hit_comparison_v006.png')
record={'states':checks,'transitions':transitions,'source_of_final':'b_removed v003 outside former A; a_removed v003 known visible basket inside former A; registered call03 raw on newly exposed B bread plus the original mixed upper junction (left of x836, 2px blend); preserve the already visible right basket floor. Shared single final PNG for both orders.','call03_reconstruction_support_pixels':int((r>0).sum()),'already_visible_basket_pixels_retained_in_former_A':int(((aa>0)&(r==0)).sum()),'fixed_rim_linen_changed':0,'initial_A_pixels_preserved_in_b_removed':True,'superseded_candidate':'v004 changed all former-A basket pixels; v005 narrower support left a light mixed edge at the upper junction. v006 includes that observed junction without changing v003 or making another ImageGen call.'}
with (OUT/'final_assembly_metrics_v006.json').open('x',encoding='utf-8') as f:json.dump(record,f,indent=2)
print(json.dumps(record,indent=2))
