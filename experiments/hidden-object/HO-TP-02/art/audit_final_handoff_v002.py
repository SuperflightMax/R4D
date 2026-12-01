"""Offline asset-contract audit only. No runtime, generation, or art modification."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
freeze=json.loads((ART/'v004/frozen_inputs_sha256_v004.json').read_text(encoding='utf-8'))
assert all(sha(p)==h for p,h in freeze.items())
paths={'both':ART/'v001/original_C2_exact.png','a_removed':ART/'v003/state_A_removed_v003.png','b_removed':ART/'v003/state_B_removed_v003.png','both_removed':ART/'v006/state_both_removed_v006.png'}
states={k:np.array(Image.open(p).convert('RGB')) for k,p in paths.items()}
src=states['both'];assert src.shape==(941,1672,3)
roi=np.zeros((941,1672),bool);roi[560:815,650:980]=True
for s in states.values():assert not np.any(s!=src,axis=2)[~roi].any()
hits={}
for n in ['both_A','both_B','a_removed_B','b_removed_A']:
 p=ART/f'v005/hit_{n}_L_v005.png';im=Image.open(p)
 assert im.mode=='L' and im.size==(1672,941)
 a=np.array(im);assert set(np.unique(a))=={0,255};hits[n]=a>=128
 assert not hits[n][~roi].any()
fixed=np.array(Image.open(ART/'v003/fixed_rim_linen_protection_native_v003.png'))>0
for m in hits.values():assert not m[595:703,755:917][fixed].any()
assert not (hits['both_A']&hits['both_B']).any()
assert np.array_equal(hits['both_A'],hits['b_removed_A'])
assert (hits['a_removed_B'][hits['both_B']]).all()
added=hits['a_removed_B']&~hits['both_B']
assert int(added.sum())==20
assert np.array_equal(added,np.array(Image.open(ART/'v005/B_newly_visible_only_L_v005.png'))>=128)
assert hits['both_A'][added].all()
assert np.array_equal(states['both'][hits['both_A']],states['b_removed'][hits['both_A']])
assert np.array_equal(states['both'][hits['both_B']],states['a_removed'][hits['both_B']])
assert np.any(states['a_removed'][added]!=states['both'][added],axis=1).all()
assert np.any(states['a_removed'][added]!=states['both_removed'][added],axis=1).all()
metrics=json.loads((ART/'v006/final_assembly_metrics_v006.json').read_text(encoding='utf-8'))
for edge in metrics['transitions']:
 s,t=edge['from'],edge['to'];d=np.any(states[s]!=states[t],axis=2)
 m=np.array(Image.open(edge['changed_mask']))>=128
 assert np.array_equal(d,m)
 # Asset-level midpoint and endpoint preservation; this is not runtime QA.
 mid=states[s].copy();mid[m]=np.rint((states[s][m].astype(float)+states[t][m])/2).astype('uint8')
 assert np.array_equal(mid[~m],states[s][~m])
 end=states[s].copy();end[m]=states[t][m]
 assert np.array_equal(end,states[t])
 for frame in [mid,end]:assert not np.any(frame!=src,axis=2)[~roi].any()
for state in states.values():
 assert np.array_equal(state[595:703,755:917][fixed],src[595:703,755:917][fixed])
 for x,y in [(850,625),(883,641)]:assert np.array_equal(state[y,x],src[y,x])
controls={}
for label,(x,y) in {'A_core':(841,649),'B_core':(803,638),'new_B':(828,647),'front_rim':(844,656),'basket_floor_after_A':(837,648),'right_fixed_bun':(883,641)}.items():
 controls[label]={'xy':[x,y],'both_A':bool(hits['both_A'][y,x]),'both_B':bool(hits['both_B'][y,x]),'a_removed_B':bool(hits['a_removed_B'][y,x]),'b_removed_A':bool(hits['b_removed_A'][y,x])}
assert controls['new_B']=={'xy':[828,647],'both_A':True,'both_B':False,'a_removed_B':True,'b_removed_A':True}
for key in ['front_rim','right_fixed_bun']:assert not any(v for k,v in controls[key].items() if k!='xy')
# x837/y648 is A in the initial picture and basket only AFTER A removal.
assert not controls['basket_floor_after_A']['a_removed_B']
receipt={'asset_audit':'PASS within explicit technical checks; art remains PARTIAL/HOLD CTO','frozen_input_files_verified':len(freeze),'first_pair_manifest_sha256':sha(ART/'first_pair_manifest_v001.json'),'full_size':[1672,941],'roi_xywh':[650,560,330,255],'outside_roi_changes_all_states':0,'hit_counts':{k:int(v.sum()) for k,v in hits.items()},'new_B_pixels':20,'source_A_unchanged_on_A_hit_in_b_removed':True,'source_B_unchanged_on_B_hit_in_a_removed':True,'fixed_rim_linen_changed':0,'transition_supports_equal_actual_differences':True,'masked_midpoints_keep_outside_pixels':True,'shared_final_path':str(paths['both_removed']),'shared_final_sha256':sha(paths['both_removed']),'asset_graph_paths':[['both','a_removed','both_removed'],['both','b_removed','both_removed']],'controls_native_xy':controls,'limitations':'No runtime clicks, animation render, desktop QA, independent visual QA or human PASS. Geometry has conservative ~1px boundary exclusion; shared-junction reconstruction remains an artistic candidate.'}
out=ART/'handoff_verification_v002.json'
with out.open('x',encoding='utf-8') as f:json.dump(receipt,f,indent=2)
print(json.dumps(receipt,indent=2))
for n,p in paths.items():print(n,sha(p),Path(p).stat().st_size)
print('call03_raw',sha(ART/'v004/call03_both_removed_raw.png'),(ART/'v004/call03_both_removed_raw.png').stat().st_size)
