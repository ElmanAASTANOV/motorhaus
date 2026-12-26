"""Puts data/timing.json into the engine files: spec.timing, spec.piston, and the words on timing drive and pistons."""
import json,os,sys,tempfile
P=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'data','')
d=json.load(open(P+'timing.json')); n=0
HOW='Rails guide the chain on its way and keep it from swinging. The tensioner is a small piston: a spring and oil pressure push it against the movable rail, and the rail presses on the chain. A ball lets oil in but not out, so the piston does not give way.'
def facts(part,new):
    old=[f for f in part.get('facts',[]) if f['k'] not in {x['k'] for x in new}]
    return new+old
for k,v in d.items():
    f=P+'engines/'+k+'.json'
    if not os.path.exists(f): print('no engine',k); continue
    e=json.load(open(f)); before=json.dumps(e,ensure_ascii=False)
    sp=(e.get('model') or {}).get('spec')
    if sp is None: continue
    if v.get('timing'): sp['timing']={a:b for a,b in v['timing'].items() if a not in('also',)}
    if v.get('piston'): sp['piston']=v['piston']
    parts=e.setdefault('parts',[])
    t=next((x for x in parts if x.get('id')=='timing'),None) or next((x for x in parts if x.get('shows')=='chain'),None)
    if t is not None:
        if v.get('timing_text'): t['text']=v['timing_text']
        if v.get('timing_facts'): t['facts']=facts(t,v['timing_facts'])
        if v.get('timing',{}).get('kind')=='chain' and v['timing'].get('tensioner')=='hydraulic' and v['timing'].get('path') and not (sp.get('cams')=='ohv'):
            g=next((x for x in parts if x.get('id')=='tensioner'),None)
            if g is None: g={'id':'tensioner','name':'Guide rails and tensioner'}; parts.insert(parts.index(t)+1,g)
            g['text']=HOW; g['shows']='chain'
            if v.get('timing_wear'): g['facts']=[{'k':'What wears','v':v['timing_wear']}]
        elif v.get('timing_wear'): t['facts']=facts(t,[{'k':'What wears','v':v['timing_wear']}])
    q=next((x for x in parts if x.get('id')=='pistons'),None) or next((x for x in parts if x.get('shows')=='pistons'),None)
    if q is not None:
        if v.get('piston_text') and len(q.get('text') or '')<70: q['text']=v['piston_text']
        if v.get('piston_facts'):
            have={x['k'] for x in q.get('facts',[])}; q['facts']=q.get('facts',[])+[x for x in v['piston_facts'] if x['k'] not in have]
    for a in ('sources','doubts'):
        L=e.setdefault(a,[]); L+= [x for x in v.get(a,[]) if x not in L]
    after=json.dumps(e,ensure_ascii=False)
    if after!=before:
        n+=1; raw=open(f).read(); ind=1 if raw.startswith('{\n "') else 2 if raw.startswith('{\n  "') else None
        fd,tmp=tempfile.mkstemp(dir=P+'engines',suffix='.tmp'); open(fd,'w').write(json.dumps(e,ensure_ascii=False,indent=ind)+('\n' if raw.endswith('\n') else '')); os.replace(tmp,f); os.chmod(f,0o644)
print('changed',n,'of',len(d))
