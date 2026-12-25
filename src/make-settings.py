"""Flatten OrcaSlicer's Flashforge Creator 5 profiles into src/settings.json.
usage: make-settings.py <OrcaSlicer/resources/profiles>"""
import json,glob,os,sys
root=sys.argv[1]; db={}
for lib in('OrcaFilamentLibrary','Flashforge'):
    for f in glob.glob(f'{root}/{lib}/**/*.json',recursive=True):
        try: d=json.load(open(f,encoding='utf-8'))
        except Exception: continue
        if 'name' in d and d.get('type') in('machine','process','filament'): db[(d['type'],d['name'])]=d
def res(t,n):
    d=db[(t,n)]; o=res(t,d['inherits']) if d.get('inherits') else {}
    if d.get('include'):
        for i in d['include']: o.update(res(t,i))
    o.update({k:v for k,v in d.items()}); return o
drop={'type','name','inherits','from','setting_id','instantiation','compatible_printers','compatible_prints','include','filament_id','description','compatible_printers_condition','compatible_prints_condition','renamed_from'}
M='Flashforge Creator 5 0.4 nozzle';P='0.12mm Standard @FF C5';F='Flashforge PLA Basic @FF C5'
m,p,f=res('machine',M),res('process',P),res('filament',F)
c={k:v for d in(p,m) for k,v in d.items() if k not in drop}
c['printer_settings_id']=M; c['default_print_profile']='0.20mm Standard @FF C5'
fil={k:(v if isinstance(v,list) else [v]) for k,v in f.items() if k not in drop}
fil['filament_ids']=[f.get('filament_id','')]
json.dump({'base':c,'filament':fil},open(os.path.join(os.path.dirname(__file__),'settings.json'),'w'),separators=(',',':'),sort_keys=True)
print(len(c),len(fil),{k:c.get(k) for k in('printable_area','printable_height','nozzle_diameter','bed_exclude_area','min_layer_height','max_layer_height','prime_tower_width','wall_generator','version','wall_loops','single_extruder_multi_material','flush_volumes_matrix','brim_type','sparse_infill_density','ooze_prevention')})
