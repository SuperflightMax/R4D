from pathlib import Path
from PIL import Image,ImageDraw
import hashlib,json,shutil
SRC=Path(r"K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png")
P=Path(r"K:\Agents\R4D\Review\HO-TP-02\art\v001")
P.mkdir(parents=True,exist_ok=True)
H="f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e"
assert hashlib.sha256(SRC.read_bytes()).hexdigest()==H
im=Image.open(SRC).convert("RGB");assert im.size==(1672,941)
copy=P/"original_C2_exact.png"
if copy.exists():raise FileExistsError(copy)
shutil.copyfile(SRC,copy)
ROI=(650,560,980,815);CROP=(755,595,917,703);SCALE=6
items={"roi_original_native_v001.png":im.crop(ROI),"pair_original_native_v001.png":im.crop(CROP)}
items["pair_edit_target_6x_v001.png"]=items["pair_original_native_v001.png"].resize((972,648),Image.Resampling.LANCZOS)
items["pair_inspection_6x_nearest_v001.png"]=items["pair_original_native_v001.png"].resize((972,648),Image.Resampling.NEAREST)
for name,asset in items.items():
 out=P/name
 if out.exists():raise FileExistsError(out)
 asset.save(out)
box=(770,620,910,670);s=10;pad=38
v=Image.new("RGB",((box[2]-box[0])*s+pad,(box[3]-box[1])*s+pad),(25,25,25))
v.paste(im.crop(box).resize(((box[2]-box[0])*s,(box[3]-box[1])*s),Image.Resampling.NEAREST),(pad,pad))
d=ImageDraw.Draw(v)
for x in range(770,911,5):
 xx=pad+(x-770)*s;d.line((xx,pad,xx,v.height),fill=(100,85,85));d.text((xx-10,5),str(x),fill="white")
for y in range(620,671,2):
 yy=pad+(y-620)*s;d.line((pad,yy,v.width,yy),fill=(100,85,85));d.text((1,yy-4),str(y),fill="white")
v.save(P/"pair_native_coordinate_grid_10x_v001.png")
(P/"input_geometry_v001.json").write_text(json.dumps({"source":str(SRC),"sha256":H,"source_size":[1672,941],"roi_xywh":[650,560,330,255],"edit_crop_xywh":[755,595,162,108],"model_presentation_upscale":6,"edit_target_size":[972,648],"upscale_filter":"Lanczos; diagnostic nearest copies also saved","note":"No new artwork is synthesized by this preparation."},indent=2),encoding="utf-8")
print(json.dumps({"first_files_root":str(P),"source_hash":H,"target_size":[972,648]}))

