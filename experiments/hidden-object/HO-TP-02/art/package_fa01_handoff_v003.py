"""Inherit the complete exact m2 contract and publish FA-01 as new m3 only."""
from pathlib import Path
from PIL import Image
import json,copy,hashlib,datetime
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art');OUT=ART/'v007'
REPO=Path(__file__).parent;TP=REPO.parent
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def info(p,origin=None):
 p=Path(p);r={'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p)}
 if p.suffix.lower()=='.png':
  im=Image.open(p);r.update(size=list(im.size),mode=im.mode)
 if origin is not None:r['origin']=list(origin)
 return r
def write_new(p,obj):
 with Path(p).open('x',encoding='utf-8') as f:json.dump(obj,f,ensure_ascii=False,indent=2)

old_manifest=ART/'art_handoff_manifest_v002.json'
assert sha(old_manifest)=='06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d'
old=json.loads(old_manifest.read_text(encoding='utf-8'));m=copy.deepcopy(old)
checks=json.loads((OUT/'fa01_verification_v007.json').read_text(encoding='utf-8'))
frozen=json.loads((OUT/'fa01_frozen_inputs_sha256_v007.json').read_text(encoding='utf-8'))
assert all(sha(p)==h for p,h in frozen.items())
new_frame=checks['common_final']
assert sha(new_frame['path'])==new_frame['sha256']
now=datetime.datetime.now(datetime.timezone.utc)
started=datetime.datetime(2026,12,1,17,34,58,tzinfo=datetime.timezone.utc)
first=datetime.datetime.fromtimestamp((OUT/'fa01_frozen_inputs_sha256_v007.json').stat().st_ctime,datetime.timezone.utc)
timing={'stage':'FA-01 exact 14-pixel continuity correction','observed_work_start_utc':started.isoformat(),'first_files_utc':first.isoformat(),'package_written_utc':now.isoformat(),'wall_seconds':round((now-started).total_seconds(),3),'active_time':'not separately measured; rough estimate 5-8 minutes','imagegen_wait_seconds':0,'imagegen_calls_additional':0,'imagegen_calls_total_HO_TP_02':3,'price':'unknown historical generation price; no new ImageGen call','separate_quota':'unknown/not measured'}
write_new(OUT/'fa01_session_metrics_v003_final.json',timing)

m['schema']='r4d-ho-tp-02-art-handoff-v003'
m['status']='FA01_FIXED_PACKAGE_COMPLETE_ART_PARTIAL_HOLD_CTO'
m['prior_handoff_manifest']=info(old_manifest)
m['addressed_documents'] += [info(TP/'work/FA01_CONTINUITY_FIX_TASK.md'),info(TP/'qa/FINAL_ART_VISUAL_QA_V001.md')]
# Runtime documentation is live while Builder works. Preserve m2 provenance
# separately rather than advertise a historical hash as the current file hash.
contract_path=str(TP/'runtime/ART_CONTRACT.md')
for i,doc in enumerate(m['addressed_documents']):
 if doc.get('path')==contract_path and sha(contract_path)!=doc['sha256']:
  m['historical_m2_contract_identity']={'recorded_path':doc['path'],'recorded_bytes':doc['bytes'],'recorded_sha256':doc['sha256'],'note':'Historical m2 identity; live document changed after m2, not modified by this FA-01 task.'}
  m['addressed_documents'][i]={**info(contract_path),'identity_only_this_task':True,'current_content_re_read_in_FA01':False,'note':'Current identity recorded for truthful references; FA-01 instructions and inherited art contract data govern this patch.'}
m['config_observed']['current_turn_context_timestamp']='2026-12-01T17:34:41.555Z'
m['selected_versions'].update(common_final='v007 FA-01 only',handoff_manifest='v003')
m['states']['both_removed']['image']=new_frame
m['states']['both_removed'].update(checks['state_checks']['both_removed'])
m['common_final']['image']=new_frame
m['transitions']=checks['transitions']
m['final_reconstruction']={
 'method':'Exact v006 base, then copy only RGB [834,644,836,651) from a_removed v003. All other v006 pixels unchanged. Full state images are authoritative.',
 'base_v006_image':old['common_final']['image'],
 'base_v006_recipe':old['final_reconstruction'],
 'fa01_existing_pixel_patch':info(OUT/'fa01_existing_RGB_patch_2x7_v007.png',(834,644)),
 'fa01_exact_copy_support':info(OUT/'fa01_exact_14px_support_L_v007.png',(0,0)),
 'copy_box_xyxy':[834,644,836,651],'pixel_filter':'none','blend':'none; direct RGB assignment',
 'effective_prior_call03_support_pixels_after_FA01':118,
 'already_visible_basket_pixels_retained_in_former_A':252,
 'source_script':info(REPO/'fa01_continuity_fix_v007.py'),
 'no_new_artistic_pixels':True,
}
m['previous_handoff_comparisons']=m['comparisons']
m['comparisons']=[info(OUT/n) for n in ['fa01_context_triptych_native_v007.png','fa01_junction_triptych_28x_v007.png','fa01_old_v006_desktop_fit_1920x1080.png','fa01_new_v007_desktop_fit_1920x1080.png']]
m['frozen_prior_handoffs']={'receipt':info(OUT/'fa01_frozen_inputs_sha256_v007.json'),'files_verified_unchanged':len(frozen),'includes_original_78_inputs_first_and_full_manifests_reports_PNGs':True}
m['verification']['receipt']=info(OUT/'fa01_verification_v007.json')
m['verification'].update(fa01_exact_changed_pixels=14,fa01_only_requested_box=True,fa01_strip_matches_a_removed=True,static_native_and_desktop_fit_reviewed=True,desktop_method='static PNG1919x1080 Lanczos on1920x1080 canvas, not monitor/browser/runtime')
m['superseded_final_candidates'].append({'image':old['common_final']['image'],'reason':'FA-01 only: 14 already visible interior pixels now inherited exactly from a_removed v003. Other v006 pixels preserved.'})
m['technical_diagnostics'].append('FA-01 direct assignment succeeded; native/28x/static desktop-fit author review found no new noticeable seam or bread remnant. No expansion or ImageGen call.')
m['technical_diagnostics'].append('First packaging audit detected a changed live ART_CONTRACT.md identity after m2. No m3 was written on that attempt. Historical m2 identity is retained separately; current document identity is recorded without changing its content. Initial timing file remains as an attempt record; final timing is authoritative.')
m['residual_art_risks']=[
 'Author ART PARTIAL v003 and A-01/B-01 remain unchanged; no separate correction opened.',
 'FA-01 14-pixel strip is exact a_removed continuity. Other118 mixed-junction pixels were not declared background or modified.',
 'Hidden surfaces remain plausible reconstruction and visible hit-mask boundary ownership has ~1 native pixel uncertainty.',
 'The single common image and offline edge identities do not prove runtime clicks/orders/reset or animation; Builder and independent QA own those checks.',
]
m['imagegen'].update(calls_previous=3,calls_this_assignment=0,calls_total_HO_TP_02=3,imagegen_failures_this_assignment=0)
m['resources']=info(OUT/'fa01_session_metrics_v003_final.json')
m['report']=info(REPO/'FA01_FIX_HANDOFF_V003.md')
m['technical_sources'] += [info(REPO/'fa01_continuity_fix_v007.py'),info(REPO/'package_fa01_handoff_v003.py')]
m['FA01']={'status':'corrected author candidate, HOLD CTO','box_xyxy':[834,644,836,651],'pixels':14,'donor':old['states']['a_removed']['image'],'base':old['common_final']['image'],'result':new_frame,'outside_box_changes':0,'max_delta_vs_v006':19,'additional_imagegen_calls':0,'same_visible_hit_masks':True,'new_B_pixels_unchanged':20}
m['scope_end']='HOLD CTO after FA-01 handoff. No runtime integration by Artist, no other corrections, no new people/access/budget/install, no commit/push/deploy.'

# Inherited source, intermediate images, all hit masks and B reveal stay exact.
assert m['source']==old['source']
for state in ['both','a_removed','b_removed']:assert m['states'][state]==old['states'][state]
for state in old['states']:assert m['states'][state]['visible_hit_masks']==old['states'][state]['visible_hit_masks']
assert m['B_reveal']==old['B_reveal']
assert m['common_final']['image']==m['states']['both_removed']['image']
for e in m['transitions']:
 assert e['source_image_sha256']==m['states'][e['from']]['image']['sha256']
 assert e['destination_image_sha256']==m['states'][e['to']]['image']['sha256']
seen={}
def verify(obj):
 if isinstance(obj,dict):
  if all(k in obj for k in ['path','bytes','sha256']):
   p=obj['path']
   if p not in seen:seen[p]=info(p)
   assert obj['sha256']==seen[p]['sha256'] and obj['bytes']==seen[p]['bytes']
  for value in obj.values():verify(value)
 elif isinstance(obj,list):
  for value in obj:verify(value)
verify(m)
assert all(sha(p)==h for p,h in frozen.items())
out=ART/'art_handoff_manifest_v003.json'
write_new(out,m)
print(json.dumps({'manifest':info(out),'file_references_verified':len(seen),'prior_files_unchanged':len(frozen),'report':m['report'],'wall_seconds':timing['wall_seconds'],'final':new_frame,'transition_changed_pixels':[e['changed_pixels'] for e in m['transitions']],'imagegen_additional':0,'imagegen_total':3},ensure_ascii=False,indent=2))
