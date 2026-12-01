"""Technical crops, guides and a frozen-input receipt; no pictorial synthesis."""
from pathlib import Path
from PIL import Image,ImageDraw
import hashlib,json
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art')
OUT=ART/'v004'
OUT.mkdir(exist_ok=False)
REPO=Path(__file__).parent
SOURCE=Path(r'K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png')
H='f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e'
assert hashlib.sha256(SOURCE.read_bytes()).hexdigest()==H
frozen=[SOURCE,ART/'first_pair_manifest_v001.json',REPO/'ARTIST_REPORT.md',REPO/'calls_v001.json',REPO/'prompts_pair_v001.json']
frozen += [p for p in sorted(ART.rglob('*')) if p.is_file() and OUT not in p.parents]
receipt={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in frozen}
(OUT/'frozen_inputs_sha256_v004.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8')
CROP=(755,595,917,703)
target=Image.open(ART/'v003/state_B_removed_v003.png').convert('RGB').crop(CROP)
target.save(OUT/'both_removed_edit_target_native_v004.png')
target.resize((972,648),Image.Resampling.LANCZOS).save(OUT/'both_removed_edit_target_6x_v004.png')
alpha=Image.open(ART/'v003/A_replacement_alpha_native_v003.png')
alpha.point(lambda x:255 if x>=128 else 0).resize((972,648),Image.Resampling.NEAREST).save(OUT/'A_removal_location_guide_6x_v004.png')

# Precise source-pixel inspection, axes outside the raster.
box=(820,638,842,655);z=24;pad=38
for label,p in [('source',SOURCE),('after_A',ART/'v003/state_A_removed_v003.png')]:
 im=Image.open(p).crop(box).resize((528,408),Image.Resampling.NEAREST)
 v=Image.new('RGB',(566,446),(24,24,24));v.paste(im,(pad,pad));d=ImageDraw.Draw(v)
 for x in range(box[0],box[2]):
  xx=pad+(x-box[0])*z;d.text((xx,4),str(x),fill='white')
 for y in range(box[1],box[3]):
  yy=pad+(y-box[1])*z;d.text((0,yy+5),str(y),fill='white')
 v.save(OUT/f'B_reveal_inspection_{label}_24x_v004.png')
prompt="Use case: precise-object-edit. Input image 1 is the unmarked EDIT TARGET, an existing painted crop from a ship bakery. In this target the larger low left bun has ALREADY been removed; its reconstructed inner wicker basket and newly exposed lower-left continuation of the tall rear bun are established context. Input image 2 is only a black/white LOCATION GUIDE: white identifies the ONE remaining small pale front-center bun to remove. Do not render the guide. Remove that small pale bun completely, revealing the naturally shadowed woven inner basket behind it and only the necessary continuation of the already present rear surfaces. The final picture must have neither the small front-center bun nor the original low left bun. Preserve the existing left basket interior, the tall rear bun, the right bun, the front braided wicker rim and its own under-rim shadows, the linen bag and all embroidery/folds. Keep the exact crop framing, perspective, soft original painterly scale, warm amber light and color. Do not shift or replace fixed neighbors. Do not create another loaf, pale remnant, a flat black hole, new cloth or a new container. Change only the white indicated small bun and the surfaces it had hidden. Return an unmarked edited crop at the same aspect ratio, no lettering or diagram."
request={'pilot':'HO-TP-02 rev2','call_number_total':3,'call_number_this_assignment':1,'intent':'both_removed via removing A from frozen b_removed v003','prompt':prompt,'referenced_image_paths':[str(OUT/'both_removed_edit_target_6x_v004.png'),str(OUT/'A_removal_location_guide_6x_v004.png')],'transparent_background':False,'source_crop_xywh':[755,595,162,108],'presentation_scale':6,'frozen_intermediate':'v003 unchanged'}
with (REPO/'prompt_final_call03_v002.json').open('x',encoding='utf-8') as f:json.dump(request,f,ensure_ascii=False,indent=2)
print(json.dumps({'prepared':str(OUT),'frozen_files':len(receipt),'request':str(REPO/'prompt_final_call03_v002.json')}))
