"""Read-only pixel verification, diagnostic edge views, and first-pair inventory."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,hashlib,datetime

ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art')
V=ART/'v003'
REPO=Path(__file__).parent
ORIGINAL=Path(r'K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png')
H='f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e'
assert hashlib.sha256(ORIGINAL.read_bytes()).hexdigest()==H
assert hashlib.sha256((ART/'v001/original_C2_exact.png').read_bytes()).hexdigest()==H
src=np.array(Image.open(ORIGINAL).convert('RGB'))
metrics=json.loads((V/'assembly_metrics_v003.json').read_text(encoding='utf-8'))
alphas=[]
for key in ['A','B']:
 p=V/f'state_{key}_removed_v003.png'
 im=Image.open(p);assert im.size==(1672,941)
 alpha=np.array(Image.open(V/f'{key}_replacement_alpha_full_v003.png'))
 alphas.append(alpha)
 changed=np.any(np.array(im)!=src,axis=2)
 outside=changed.copy();outside[560:815,650:980]=False
 assert outside.sum()==0
 assert not changed[alpha==0].any()
 assert metrics[key]['fixed_rim_linen_changed']==0
 if key=='B': assert metrics[key]['changed_source_A_protected_pixels']==0

# Native-pixel detail comparisons; annotations stay off artwork.
box=(777,626,862,660); zoom=12;w=(box[2]-box[0])*zoom;h=(box[3]-box[1])*zoom
sheet=Image.new('RGB',(w,3*(h+26)),(24,24,24));d=ImageDraw.Draw(sheet)
paths=[ORIGINAL,V/'state_A_removed_v003.png',V/'state_B_removed_v003.png']
for i,(label,p) in enumerate(zip(['SOURCE x777..862 y626..660','A REMOVED / inspect new B edge near x827..833 y644..651','B REMOVED / inspect join near x817..833 y631..643'],paths)):
 y=i*(h+26);d.text((8,y+6),label,fill='white')
 sheet.paste(Image.open(p).crop(box).resize((w,h),Image.Resampling.NEAREST),(0,y+26))
out=V/'first_pair_edge_comparison_12x_v003.png'
if out.exists():raise FileExistsError(out)
sheet.save(out)

def fileinfo(p):
 data=p.read_bytes();r={'path':str(p),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
 if p.suffix.lower()=='.png':
  im=Image.open(p);r.update(size=list(im.size),mode=im.mode)
 return r

record={
 'pilot':'HO-TP-02 rev1','stage':'first intermediate pair only; HOLD CTO',
 'source':fileinfo(ORIGINAL),'roi_xywh':[650,560,330,255],
 'edit_crop_xywh':[755,595,162,108],'edit_presentation_upscale':6,
 'patch_placement_xy':[755,595],'coordinate_convention':'full source, x right/y down, boxes half-open',
 'selected_states':{k:str(V/f'state_{k}_removed_v003.png') for k in ['A','B']},
 'source_crop_native':str(ART/'v001/pair_original_native_v001.png'),
 'selected_comparison':str(V/'first_pair_comparison_6x_v003.png'),
 'edge_comparison':str(out),
 'raws':{k:str(ART/f'v001/call0{i}_{k}_removed_raw.png') for i,k in [(1,'A'),(2,'B')]},
 'builtin_imagegen_calls_actual':2,'calls_log':str(REPO/'calls_v001.json'),
 'prompts':str(REPO/'prompts_pair_v001.json'),
 'method':'ImageGen reconstruction only; raw SIFT similarity registration; downsample to original pixel scale; supersampled traced alpha; source pixel protection for front rim/linen, and A for B-removal. No code-drawn pictorial detail.',
 'first_pair_alpha_intersection_pixels':int(((alphas[0]>0)&(alphas[1]>0)).sum()),
 'alpha_note':'Replacement alphas are state-specific compositing supports, not hit masks. Their present disjointness does not prove independent removals, a common final state, either order, or B hit-mask growth.',
 'pixel_checks':metrics,
 'residuals':[
  'B-removed: tonal/material join of revealed lower-left continuation of the tall rear bun and basket at x817..833,y631..643 remains a visual concern for CTO review.',
  'A-removed: narrow new B continuation at about x827..833,y644..651 is a plausible generated reconstruction; roundness/connection to original dark score needs independent review.',
  'Source is already soft at native resolution; traced shared contour and AA ownership have about one-pixel uncertainty.',
  'No both-removed state, revealed-B hit mask, animation/runtime order checks, desktop QA or human art acceptance in this checkpoint.'
 ],
 'versions':'v001 rejected initial narrow technical alphas; v002 removed A halo but B still had an outer crust remnant; v003 expands only B removal boundary and retains A solution. All raws and previous versions kept.',
 'cost':'unknown; existing built-in subscription route only; no separate quota measurement',
 'inventory':[fileinfo(p) for p in sorted(ART.rglob('*')) if p.is_file()],
 'technical_sources':[fileinfo(p) for p in sorted(REPO.glob('*')) if p.is_file() and p.name!='ARTIST_REPORT.md'],
}
p=ART/'first_pair_manifest_v001.json'
with p.open('x',encoding='utf-8') as f:json.dump(record,f,ensure_ascii=False,indent=2)
print(json.dumps({'manifest':str(p),'files':len(record['inventory']),'intersection':record['first_pair_alpha_intersection_pixels'],'selected':record['selected_states'],'checks':{k:{x:metrics[k][x] for x in ['changed_pixels','changed_bbox_xyxy','changed_outside_ROI','changed_outside_alpha','fixed_rim_linen_changed','changed_source_A_protected_pixels']} for k in ['A','B']}},ensure_ascii=False,indent=2))
