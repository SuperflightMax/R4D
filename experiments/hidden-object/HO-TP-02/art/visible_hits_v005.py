"""Manually traced object-only input geometry, based on inspected native pixels.
This is not artistic drawing and does not derive hit silhouettes from edit alphas.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art');OUT=ART/'v005';OUT.mkdir(exist_ok=True)
def save(im,name):
 p=OUT/name
 if p.exists():raise FileExistsError(p)
 im.save(p)
origin=(755,595);size=(162,108)
def traced(points):
 z=16;m=Image.new('L',(size[0]*z,size[1]*z),0)
 ImageDraw.Draw(m).polygon([((x-origin[0])*z,(y-origin[1])*z) for x,y in points],fill=255)
 a=np.array(m.resize(size,Image.Resampling.BOX))>=128
 return a
# A: visible loaf core, no lower contact/rim band or blended exterior pixels.
Apoly=[(832,641),(839,641),(845,643),(850,645),(854,648),(857,651),(858,653),(846,653),(838,652),(832,651),(827,650),(825,649),(826,646),(829,643)]
# B: outer bread surface and its own dark score, excluding the foreground A.
Bpoly=[(781,634),(785,632),(793,630),(801,630),(809,630),(817,632),(823,635),(827,639),(829,641),(827,643),(826,645),(825,648),(825,650),(816,650),(807,649),(799,648),(791,645),(784,640)]
A=traced(Apoly);B=traced(Bpoly)
fixed=np.array(Image.open(ART/'v003/fixed_rim_linen_protection_native_v003.png'))>0
aa=np.array(Image.open(ART/'v003/A_replacement_alpha_native_v003.png'))
ba=np.array(Image.open(ART/'v003/B_replacement_alpha_native_v003.png'))
A[fixed]=False;B[fixed|A|(aa>0)]=False
assert not (A & (ba>0)).any()

# Explicit irregular scanline tracing of the newly visible orange B edge.
# These are observed bread pixels, NOT the dark basket at x831 and beyond.
reveal_rows={644:[828,829],645:[827,829],646:[827,829],647:[826,829],648:[826,829],649:[827,829],650:[829,829]}
added=np.zeros((108,162),bool)
for y,(x0,x1) in reveal_rows.items():added[y-595,x0-755:x1-755+1]=True
assert not (added&fixed).any()
assert not (added&B).any()
assert (aa[added]>0).all()
# This visible fragment lay in front-bun pixels before A removal.
assert (A[added]).all()
Bafter=B|added

masks={'both_A':A,'both_B':B,'a_removed_B':Bafter,'b_removed_A':A}
stats={}
for name,mask in masks.items():
 full=np.zeros((941,1672),np.uint8);full[595:703,755:917]=mask.astype('uint8')*255
 fname=f'hit_{name}_L_v005.png'
 save(Image.fromarray(full,'L'),fname)
 ys,xs=np.where(full>0)
 stats[name]={'path':str(OUT/fname),'origin':[0,0],'size':[1672,941],'mode':'L','values':[0,255],'read':'L>=128, not PNG alpha','pixels':int(mask.sum()),'bbox_xyxy':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]}
full=np.zeros((941,1672),np.uint8);full[595:703,755:917]=added.astype('uint8')*255
save(Image.fromarray(full,'L'),'B_newly_visible_only_L_v005.png')
src=np.array(Image.open(ART/'v001/pair_original_native_v001.png').convert('RGB'))
after=np.array(Image.open(ART/'v003/state_A_removed_v003.png').convert('RGB'))[595:703,755:917]
assert np.array_equal(src[B],after[B])
assert np.any(src[added]!=after[added],axis=1).all()
assert not (A&B).any()

# On-art overlays are diagnostic copies, never runtime states.
sheet=Image.new('RGB',(972,3*350),(24,24,24));draw=ImageDraw.Draw(sheet)
rows=[('B initial / object-only',src,B,(70,220,255)),('B after A / object-only',after,Bafter,(70,220,255)),('NEW B bread only / not basket',after,added,(255,70,200))]
for i,(label,raster,mask,color) in enumerate(rows):
 y=i*350;draw.text((8,y+6),label,fill='white')
 plain=Image.fromarray(raster).resize((486,324),Image.Resampling.NEAREST)
 overlay=raster.astype(float);overlay[mask]=.55*overlay[mask]+.45*np.array(color)
 sheet.paste(plain,(0,y+26));sheet.paste(Image.fromarray(overlay.astype('uint8')).resize((486,324),Image.Resampling.NEAREST),(486,y+26))
save(sheet,'B_initial_after_A_new_fragment_comparison_v005.png')

# Enlarged comparison retains the actual newly visible texture beside its mask.
box=(820,638,842,655);z=24;w=528;h=408
detail=Image.new('RGB',(w*2,2*(h+26)),(24,24,24));d=ImageDraw.Draw(detail)
for row,(label,raster) in enumerate([('SOURCE: these new B pixels were behind A',src),('A REMOVED: orange bread edge; dark basket excluded',after)]):
 y=row*(h+26);d.text((6,y+6),label,fill='white')
 crop=Image.fromarray(raster).crop((65,43,87,60))
 detail.paste(crop.resize((w,h),Image.Resampling.NEAREST),(0,y+26))
 overlay=raster.astype(float);overlay[added]=overlay[added]*.35+np.array([255,0,210])*.65
 detail.paste(Image.fromarray(overlay.astype('uint8')).crop((65,43,87,60)).resize((w,h),Image.Resampling.NEAREST),(w,y+26))
save(detail,'B_reveal_real_pixels_and_mask_24x_v005.png')
record={'A_polygon':Apoly,'B_initial_polygon':Bpoly,'new_B_irregular_scanlines_full_coords':reveal_rows,'new_B_pixels':int(added.sum()),'new_B_bbox_xyxy':[826,644,830,651],'masks':stats,'original_B_hit_pixels_unchanged_after_A':True,'new_B_pixels_originally_in_visible_A':True,'limitations':'Conservative exclusion of antialiased boundary pixels (~1 native pixel); no front rim/linen/background/cast-shadow area. Not replacement alphas. New B belongs to generated reconstruction, not known hidden truth.'}
with (OUT/'visible_hit_geometry_v005.json').open('x',encoding='utf-8') as f:json.dump(record,f,indent=2)
print(json.dumps(record,indent=2))
