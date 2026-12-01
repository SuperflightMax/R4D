"""Exact file-based handoff. Metadata and hashes only; no art/runtime changes."""
from pathlib import Path
from PIL import Image
import hashlib,json,datetime
ART=Path(r'K:\Agents\R4D\Review\HO-TP-02\art')
REPO=Path(__file__).parent
TP=REPO.parent
SOURCE=Path(r'K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png')

def info(path,origin=None):
 p=Path(path);data=p.read_bytes()
 d={'path':str(p),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
 if p.suffix.lower()=='.png':
  im=Image.open(p);d.update(size=list(im.size),mode=im.mode)
 if origin is not None:d['origin']=list(origin)
 return d

def write_new(p,data):
 with p.open('x',encoding='utf-8') as f:json.dump(data,f,ensure_ascii=False,indent=2)

audit=json.loads((ART/'handoff_verification_v002.json').read_text(encoding='utf-8'))
geom=json.loads((ART/'v005/visible_hit_geometry_v005.json').read_text(encoding='utf-8'))
assembly=json.loads((ART/'v006/final_assembly_metrics_v006.json').read_text(encoding='utf-8'))
clock=datetime.datetime.now(datetime.timezone.utc)
started=datetime.datetime(2026,12,1,17,5,18,tzinfo=datetime.timezone.utc)
timing={
 'stage':'HO-TP-02 final art preparation after first pair',
 'turn_context_timestamp':'2026-12-01T17:05:02.938Z',
 'observed_work_start_utc':started.isoformat(),'first_new_files_utc':'2026-12-01T17:07:03Z',
 'package_written_utc':clock.isoformat(),'observed_wall_seconds':round((clock-started).total_seconds(),3),
 'imagegen_call03_start_utc':'2026-12-01T17:07:42Z','imagegen_call03_end_utc':'2026-12-01T17:08:01Z',
 'imagegen_wait_tool_seconds_this_stage':19.7,'imagegen_wait_tool_seconds_total_HO_TP_02':54.2,
 'active_time':'not separately measured; rough estimate 10-15 min for this stage',
 'price':'unknown','separate_imagegen_quota':'not measured; no independent counter',
 'call_count':{'previous':2,'this_stage':1,'total_HO_TP_02':3},
}
write_new(ART/'handoff_session_metrics_v002.json',timing)

frames={
 'both':SOURCE,'a_removed':ART/'v003/state_A_removed_v003.png',
 'b_removed':ART/'v003/state_B_removed_v003.png','both_removed':ART/'v006/state_both_removed_v006.png',
}
mask_names={'both':{'A':'both_A','B':'both_B'},'a_removed':{'A':None,'B':'a_removed_B'},'b_removed':{'A':'b_removed_A','B':None},'both_removed':{'A':None,'B':None}}
states={}
for state,p in frames.items():
 masks={}
 for obj,name in mask_names[state].items():
  masks[obj]=None if name is None else {**info(ART/f'v005/hit_{name}_L_v005.png',(0,0)),'on_pixels':geom['masks'][name]['pixels'],'read':'L>=128; NOT PNG alpha','bbox_xyxy':geom['masks'][name]['bbox_xyxy']}
 states[state]={'image':info(p,(0,0)),'visible_hit_masks':masks,'present_objects':[o for o,m in masks.items() if m is not None],**assembly['states'][state]}

transitions=[]
for e in assembly['transitions']:
 transitions.append({**e,'changed_mask':info(e['changed_mask'],(0,0)),'source_state':e['from'],'destination_state':e['to'],'destination_image_sha256':states[e['to']]['image']['sha256'],'support_definition':'1 iff any RGB channel differs between exact source/destination images; no expanded rectangle','duration_hint_ms':200})

raws=[]
for call,path,request,log in [
 (1,ART/'v001/call01_A_removed_raw.png',REPO/'prompts_pair_v001.json',REPO/'calls_v001.json'),
 (2,ART/'v001/call02_B_removed_raw.png',REPO/'prompts_pair_v001.json',REPO/'calls_v001.json'),
 (3,ART/'v004/call03_both_removed_raw.png',REPO/'prompt_final_call03_v002.json',REPO/'call03_actual_v002.json')]:
 raws.append({'call':call,'raw':info(path),'exact_request':info(request),'actual_log':info(log)})

comparison_paths=[
 ART/'v006/four_states_comparison_3x_v006.png',ART/'v006/four_states_edges_12x_v006.png',
 ART/'v006/A_initial_and_after_B_hit_comparison_v006.png',
 ART/'v005/B_initial_after_A_new_fragment_comparison_v005.png',ART/'v005/B_reveal_real_pixels_and_mask_24x_v005.png',
]
script_names=['prepare_final_v004.py','assemble_final_v004.py','visible_hits_v004.py','visible_hits_v005.py','refine_common_final_v005.py','refine_common_final_v006.py','audit_final_handoff_v002.py','package_art_handoff_v002.py']
record={
 'schema':'r4d-ho-tp-02-art-handoff-v002','pilot':'HO-TP-02 rev2','date':'2026-12-01',
 'staff_id':'concept-artist-r4d-ho01-f-01','status':'PACKAGE_COMPLETE_ART_PARTIAL_HOLD_CTO',
 'normative_card':{'commit':'cf834d5129cd3debe048ece9a8f6e9844095ef9b','path':'orders/art-2d/HO-TECH-PILOT-02.md','blob':'5563a9f8e131b2e4825aea138f4bcafec61dcb42','read_fully':True},
 'addressed_documents':[info(TP/p) for p in ['work/FINAL_ART_PREPARATION_TASK.md','work/CARD_REV2_CONTINUITY.md','qa/CTO_PAIR_REVIEW.md','runtime/ART_CONTRACT.md']],
 'config_observed':{'model':'gpt-6.1-sol','reasoning':'xhigh','cwd':r'D:\dev\R4D','host':'local WIN-36E9FF9EJM0','process_project_doc_max_bytes':0,'resume_project_doc_max_bytes':'not separately exposed; confirmed by CTO','project_AGENTS_or_S_read':False},
 'source':info(SOURCE,(0,0)),
 'coordinate_system':{'native_size':[1672,941],'origin':[0,0],'axes':'x right / y down','roi_xywh':[650,560,330,255],'roi_xyxy_half_open':[650,560,980,815],'box_convention':'half-open x0,y0,x1,y1'},
 'selected_versions':{'both':'exact C2 original','intermediates':'frozen v003','visible_hit_masks':'v005','common_final':'v006','handoff_manifest':'v002'},
 'states':states,
 'actions':{'both':{'A':'a_removed','B':'b_removed'},'a_removed':{'B':'both_removed'},'b_removed':{'A':'both_removed'},'both_removed':{}},
 'reset_destination':'both','absent_object_pickup':'no transition; no respawn',
 'transitions':transitions,
 'common_final':{'state':'both_removed','image':info(frames['both_removed'],(0,0)),'shared_by_paths':[['both','a_removed','both_removed'],['both','b_removed','both_removed']],'asset_graph_endpoint_identity':True,'runtime_orders_tested':False},
 'hit_mask_semantics':{'format':'PNG mode L, binary 0/255','threshold':128,'read_channel':'luminance L, not PNG alpha','absent_object_mask':None,'object_only':True,'antialiased_boundary_exclusion_approx_native_px':1,'not_replacement_alphas':True,'manual_source_and_state_raster_tracing':info(ART/'v005/visible_hit_geometry_v005.json')},
 'B_reveal':{'newly_visible_mask':info(ART/'v005/B_newly_visible_only_L_v005.png',(0,0)),'pixels':20,'bbox_xyxy':[826,644,830,651],'description':'irregular visible orange bread edge in a_removed v003; dark basket excluded; all new mask pixels originally lie in A hit core','initial_B_core_unchanged':True,'control_xy':[828,647],'initial_at_control':'A=true; B=false','after_A_at_control':'A=null; B=true','after_B_at_control':'A=true; B=null','hidden_shape_status':'generated plausible reconstruction, not source truth'},
 'native_controls':audit['controls_native_xy'],
 'final_reconstruction':{'method':assembly['source_of_final'],'call03_native_patch':info(ART/'v006/revealed_B_restoration_patch_native_v006.png',(755,595)),'call03_composite_alpha':info(ART/'v006/revealed_B_restoration_alpha_native_v006.png',(755,595)),'alpha_is_not_hit_mask':True,'new_raw_support_pixels':132,'already_visible_basket_pixels_retained_in_former_A':238,'registration':info(ART/'v004/final_assembly_metrics_v004.json'),'final_assembly_metrics':info(ART/'v006/final_assembly_metrics_v006.json'),'artistic_pixels_source':'built-in ImageGen raws only; code performs crop/registration/masks/compositing'},
 'raw_outputs':raws,
 'edit_inputs':[info(ART/'v001/pair_original_native_v001.png',(755,595)),info(ART/'v004/both_removed_edit_target_native_v004.png',(755,595)),info(ART/'v004/both_removed_edit_target_6x_v004.png'),info(ART/'v004/A_removal_location_guide_6x_v004.png')],
 'comparisons':[info(p) for p in comparison_paths],
 'frozen_first_pair':{'manifest':info(ART/'first_pair_manifest_v001.json'),'report':info(REPO/'ARTIST_REPORT.md'),'freeze_receipt':info(ART/'v004/frozen_inputs_sha256_v004.json'),'all_frozen_file_hashes_unchanged':True,'files_verified':78,'art_verdict':'PARTIAL unchanged'},
 'verification':{'receipt':info(ART/'handoff_verification_v002.json'),'offline_asset_checks':True,'independent_technical_QA':False,'independent_visual_QA_read_or_performed':False,'desktop_or_runtime_test':False,'human_art_acceptance':False},
 'superseded_final_candidates':[
  {'image':info(ART/'v004/state_both_removed_v004.png'),'reason':'changes all former-A basket pixels despite some already being visible'},
  {'image':info(ART/'v005/state_both_removed_v005.png'),'reason':'narrow reveal support left visible light upper mixed edge'},
 ],
 'technical_diagnostics':['First hit assertion rejected x828/y650 from the new fragment; final growth 20 rather than 21 pixels.','An audit initially treated x837/y648 as basket in every state; corrected state condition, since it is A in both and basket only after A removal. No image changed by this test correction.'],
 'residual_art_risks':[
  'Author ART PARTIAL v003 retained. Tall rear bun reconstruction tonal join around x817..833/y631..643 remains in b_removed and common final.',
  '20 new B hit pixels represent visible reconstructed bread, with ~1 native pixel edge uncertainty.',
  'B removal after A affects 132 pixels of mixed/revealed junction beyond initial B support; includes AA/context and possible already visible material. This local temporal/art consistency risk needs visual review.',
  'Four images/transition supports share a single final but do not prove real runtime clicks, masking, animation or reset.',
 ],
 'imagegen':{'route':'built-in image_gen.imagegen only','calls_previous':2,'calls_this_assignment':1,'calls_total_HO_TP_02':3,'imagegen_failures_this_assignment':0,'price':'unknown','separate_quota':'not measured','no_API_CLI_fallback':True},
 'resources':info(ART/'handoff_session_metrics_v002.json'),
 'report':info(REPO/'ART_HANDOFF_V002.md'),
 'technical_sources':[info(REPO/n) for n in script_names],
 'scope_end':'HOLD CTO; Builder HOLD, no runtime integration/publication authorized by this package. No new people/access/budget/install, no changes to HO-TP-01, no commit/push/deploy.',
}
assert record['source']['sha256']=='f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e'
# Verify all manifest file references before publishing the manifest itself.
checked={}
def verify(obj):
 if isinstance(obj,dict):
  if all(k in obj for k in ['path','bytes','sha256']):
   p=Path(obj['path']);assert p.is_file()
   if str(p) not in checked:checked[str(p)]=info(p)
   assert checked[str(p)]['bytes']==obj['bytes'] and checked[str(p)]['sha256']==obj['sha256']
  for v in obj.values():verify(v)
 elif isinstance(obj,list):
  for v in obj:verify(v)
verify(record)
out=ART/'art_handoff_manifest_v002.json'
write_new(out,record)
print(json.dumps({'manifest':info(out),'references_verified':len(checked),'report':record['report'],'common_final':record['common_final']['image'],'wall_seconds_this_stage':timing['observed_wall_seconds'],'calls_total':3},ensure_ascii=False,indent=2))
