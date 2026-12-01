"""Register the single final ImageGen output and composite only former A.
New pictorial pixels are exclusively from call03 raw; v003 stays untouched.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import cv2,numpy as np,json
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art');OUT=ART/'v004'
def save(im,name):
 p=OUT/name
 if p.exists():raise FileExistsError(p)
 im.save(p)
base=Image.open(ART/'v003/state_B_removed_v003.png').convert('RGB')
src=Image.open(ART/'v001/original_C2_exact.png').convert('RGB')
target=Image.open(OUT/'both_removed_edit_target_6x_v004.png').convert('RGB')
raw=Image.open(OUT/'call03_both_removed_raw.png').convert('RGB')
size=(972,648);tg=np.array(target);rr=np.array(raw.resize(size,Image.Resampling.LANCZOS))
sift=cv2.SIFT_create(nfeatures=5000)
context=np.full((648,972),255,np.uint8)
cv2.rectangle(context,((820-755)*6,(637-595)*6),((863-755)*6,(658-595)*6),0,-1)
kt,dt=sift.detectAndCompute(cv2.cvtColor(tg,cv2.COLOR_RGB2GRAY),context)
kr,dr=sift.detectAndCompute(cv2.cvtColor(rr,cv2.COLOR_RGB2GRAY),context)
good=[a for a,b in cv2.BFMatcher().knnMatch(dr,dt,k=2) if a.distance<.75*b.distance]
assert len(good)>=12
p=np.float32([kr[m.queryIdx].pt for m in good]);q=np.float32([kt[m.trainIdx].pt for m in good])
matrix,inliers=cv2.estimateAffinePartial2D(p,q,method=cv2.RANSAC,ransacReprojThreshold=3,maxIters=10000,confidence=.999)
assert matrix is not None
scale=float(np.linalg.norm(matrix[:,0]));angle=float(np.degrees(np.arctan2(matrix[1,0],matrix[0,0])))
assert .96<scale<1.04 and abs(angle)<2 and np.max(abs(matrix[:,2]))<25
registered=cv2.warpAffine(rr,matrix,size,flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REFLECT_101)
native=Image.fromarray(registered).resize((162,108),Image.Resampling.LANCZOS)
save(Image.fromarray(registered),'both_removed_registered_6x_v004.png')
save(native,'both_removed_registered_native_v004.png')
alpha=Image.open(ART/'v003/A_replacement_alpha_native_v003.png')
a=np.array(alpha)[:,:,None]/255.
b=np.array(base);orig=b[595:703,755:917]
mixed=np.rint(np.array(native)*a+orig*(1-a)).astype('uint8')
b[595:703,755:917]=mixed
final=Image.fromarray(b)
save(final,'state_both_removed_v004.png')
save(final.crop((650,560,980,815)),'state_both_removed_roi_native_v004.png')
save(alpha,'both_removed_from_b_removed_alpha_native_v004.png')
save(Image.fromarray(np.dstack((np.array(native),np.array(alpha)))),'both_removed_from_b_removed_patch_native_v004.png')
full_alpha=np.zeros((941,1672),np.uint8);full_alpha[595:703,755:917]=np.array(alpha)
save(Image.fromarray(full_alpha),'both_removed_from_b_removed_alpha_full_v004.png')
fixed=np.array(Image.open(ART/'v003/fixed_rim_linen_protection_native_v003.png'))>0
assert np.array_equal(mixed[fixed],orig[fixed])
assert not np.any(b!=np.array(base),axis=2)[full_alpha==0].any()

states={
 'both':src,'a_removed':Image.open(ART/'v003/state_A_removed_v003.png').convert('RGB'),
 'b_removed':base,'both_removed':final,
}
roi=np.zeros((941,1672),bool);roi[560:815,650:980]=True
checks={}
for name,im in states.items():
 diff=np.any(np.array(im)!=np.array(src),axis=2)
 assert not diff[~roi].any()
 ys,xs=np.where(diff)
 checks[name]={'changed_vs_source':int(diff.sum()),'outside_roi':0,'bbox_xyxy':None if not diff.any() else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]}

edges=[('both','a_removed','A'),('both','b_removed','B'),('a_removed','both_removed','B'),('b_removed','both_removed','A')]
transitions=[]
for s,t,item in edges:
 d=np.any(np.array(states[s])!=np.array(states[t]),axis=2)
 ys,xs=np.where(d);box=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
 name=f'transition_{s}_to_{t}_changed_L_v004.png'
 save(Image.fromarray((d*255).astype('uint8')),name)
 transitions.append({'from':s,'to':t,'pickup':item,'changed_pixels':int(d.sum()),'bbox_xyxy':box,'changed_mask':str(OUT/name),'origin':[0,0],'duration_hint_ms':200,'method':'interpolate source/destination RGB only where changed mask L>=128; outside mask copy source exactly; finish at exact destination PNG'})

sheet=Image.new('RGB',(972,2*(324+26)),(24,24,24));draw=ImageDraw.Draw(sheet)
for i,(name,im) in enumerate(states.items()):
 x=(i%2)*486;y=(i//2)*350
 draw.text((x+8,y+6),name+' (3x native crop)',fill='white')
 sheet.paste(im.crop((755,595,917,703)).resize((486,324),Image.Resampling.NEAREST),(x,y+26))
save(sheet,'four_states_comparison_3x_v004.png')
record={'registration_matrix':matrix.tolist(),'matches':len(good),'inliers':int(inliers.sum()),'scale':scale,'angle_deg':angle,'median_error_6x_px':float(np.median(np.linalg.norm(cv2.transform(p[:,None,:],matrix)[:,0,:]-q,axis=1)[inliers.ravel()>0])),'states':checks,'transitions':transitions,'fixed_mask_changed_pixels':0,'call03_composite_outside_A_alpha_changes':0,'final_method':'Frozen b_removed v003 plus registered call03 pixels within A alpha. One common final, not a union of independent old patches.'}
with (OUT/'final_assembly_metrics_v004.json').open('x',encoding='utf-8') as f:json.dump(record,f,indent=2)
print(json.dumps(record,indent=2))
