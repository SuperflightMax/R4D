"""Technical source-coordinate guides only; no artistic pixels are synthesized."""
from pathlib import Path
from PIL import Image, ImageDraw
import json

ROOT=Path(r"K:\Agents\R4D\Review\HO-TP-02\art\v001")
REPO=Path(__file__).parent
CROP=(755,595,917,703)
SCALE=6
POLYGONS={
 "A":[(829,642),(833,641),(838,641),(842,642),(845,644),(849,646),(852,649),(856,652),(856,654),(847,654),(840,653),(833,653),(828,652),(824,651),(823,650),(824,647),(826,644)],
 "B":[(779,635),(784,632),(794,630),(803,630),(812,631),(819,634),(824,637),(828,641),(830,644),(829,648),(825,651),(816,652),(807,652),(798,650),(790,646),(783,641)]
}
masks={}
for key,points in POLYGONS.items():
 m=Image.new('L',(162,108),0)
 ImageDraw.Draw(m).polygon([(x-CROP[0],y-CROP[1]) for x,y in points],fill=255)
 masks[key]=m
# B is behind A. A's visible source silhouette remains protected in B-removed.
import numpy as np
b=np.array(masks['B']); b[np.array(masks['A'])>0]=0
masks['B']=Image.fromarray(b)
for key,m in masks.items():
 m.save(ROOT/f'{key}_localization_native_v001.png')
 m.resize((972,648),Image.Resampling.NEAREST).save(ROOT/f'{key}_localization_6x_v001.png')
target=str(ROOT/'pair_edit_target_6x_v001.png')
common='Use case: precise-object-edit. Asset: a local restoration crop of the existing warm painted ship bakery. Input image 1 is the unmarked EDIT TARGET. Input image 2 is only a black/white LOCATION GUIDE: white identifies the bun to remove, black is protected context; do not render the guide. Keep the exact crop framing, same perspective, scale, soft painterly texture, amber sunlight and warm interior shadows. Preserve the fixed front braided wicker rim and its under-rim darkness, the linen bag and red embroidery, the tall rear bun and the right bun. No new objects, no lettering, no diagram, no broad restyling. Return the edited unmarked crop at the same aspect ratio. '
prompts={
 'call01_A_removed':common+'Remove only the SMALL PALE ROUND BUN at the front center, immediately behind the woven rim (white in image 2). Keep the larger low round bun behind-left, including all of its already visible crust and its dark scored crease. Where the small bun was occluding its lower-right edge, plausibly continue that larger bun\'s existing rounded edge into the newly exposed small sliver; beneath/beside that continuation reveal the naturally shadowed basket interior. The larger left bun must remain recognizably the same bun at the same place, not a new loaf and not a straight cut-off. Do not remove its dark score as though it were a cast shadow. Remove the small bun completely without a pale remnant; keep the front wicker exactly in front. Change only the former small bun and the minimal newly exposed surface behind it.',
 'call02_B_removed':common+'Remove only the LARGER LOW ROUND BUN BEHIND-LEFT (white in image 2), with its own scored crust, leaving the SMALL PALE FRONT-CENTER BUN completely unchanged in place, shape, size and visible contour. Keep that small bun and the existing woven front rim as foreground occluders. Reconstruct the newly visible shaded wicker basket interior behind the removed left bun: coherent woven inner wall with restrained warm reflected light and natural dark recesses, consistent with the original basket. Preserve the adjacent linen edge/embroidery and its folds, the rear tall bun and right bun, and all existing wicker rim strands. Do not replace the missing bun with another bread or a flat featureless hole. Change only the removed larger left bun and its newly exposed background.'
}
record={"use_case":"precise-object-edit","edit_target":target,"localization_polygons_full_source":POLYGONS,"prompts":prompts,"calls":[]}
out=REPO/'prompts_pair_v001.json'
if out.exists(): raise FileExistsError(out)
out.write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
print(out)
