"""Puts data/belts.json into the engine files: spec.belts, the button, and the words on belts and crank pulley."""
import json,os,tempfile
P=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'data','')
d=json.load(open(P+'belts.json')); L=d['layouts']; n=0
WORD={'water':'water pump','alt':'alternator','steer':'steering pump','ac':'air conditioning'}
def join(a): return a[0] if len(a)==1 else ', '.join(a[:-1])+' and '+a[-1]
for k,v in d['engines'].items():
    f=P+'engines/'+k+'.json'; e=json.load(open(f)); before=json.dumps(e,ensure_ascii=False); sp=e['model']['spec']; lay=json.loads(json.dumps(L[v['layout']])) if v.get('layout') else None
    parts=e.setdefault('parts',[]); parts[:]=[p for p in parts if p.get('id') not in('belts','damper')]
    foc=e['model'].setdefault('focus',[]); foc[:]=[x for x in foc if x['id']!='belt']; sp.pop('belts',None)
    if lay:
        lay.update(v.get('spec',{})); sp['belts']=lay; W=dict(WORD); 
        if lay.get('dynamo'): W['alt']='dynamo'
        i=next((i for i,x in enumerate(foc) if x['id']=='chain'),len(foc)-1); foc.insert(i+1,{'id':'belt','name':'Belts'})
        runs=lay['runs']; vee=bool(runs[0].get('vee')); num=['','one','two','three'][len(runs)]; Num=num.capitalize()
        kind='V-belt' if vee else 'ribbed belt'
        lists=[[W[c[0]] for c in r['run'] if c[0] in W] for r in runs]
        if lay.get('friction'): text='One ribbed belt turns the '+join(lists[0])+'. A small friction wheel presses on the belt and turns the water pump; it can swing away, so that the pump rests while the engine warms up.'
        elif len(runs)==1: text='One '+kind+' runs round the crank pulley and turns the '+join(lists[0])+'.'
        else: text=Num+' '+kind+'s run round the crank pulley. The first turns the '+join(lists[0])+', the second the '+join(lists[1])+(', the third the '+join(lists[2]) if len(lists)>2 else '')+'.'
        if lay['runs'][0].get('double'): text+=' The belt has ribs on both sides, so its back can turn a wheel too.'
        if vee: ten='The '+W['alt']+' sits on a slotted strap. Swing it out and the belt is tight.'
        elif lay.get('tension')=='hydraulic': ten='A roller on an arm presses on each belt; a spring with an oil damper pushes the arm.'
        elif any(r.get('elastic') for r in runs): ten='A roller on a sprung arm keeps the long belt tight. The short belt is elastic and needs no roller.'
        else: ten='A roller on a sprung arm keeps '+('each belt' if len(runs)>1 else 'the belt')+' tight as it warms up and wears.'
        facts=[]
        if v.get('ribs'): facts.append({'k':'Ribs','v':v['ribs']})
        facts+=v.get('facts',[])
        p={'id':'belts','name':'Belt drive','text':v.get('text') or text+' '+ten,'shows':'belt'}
        if facts: p['facts']=facts
        at=next((i for i,x in enumerate(parts) if x.get('id') in('tensioner','timing')),len(parts)-1)
        if at>=0 and at+1<len(parts) and parts[at+1].get('id')=='tensioner': at+=1
        parts.insert(at+1,p)
        dm=v.get('damper')
        if dm is None and lay.get('damp') is not False and not vee: dm='The crank pulley is a vibration damper as well. Every power stroke twists the crankshaft a little. A heavy ring on a layer of rubber swings against this and calms it.'
        if dm is None and vee: dm='The pulley sits on the nose of the crankshaft'+(', together with the vibration damper: a heavy ring on a layer of rubber that calms the twisting of the crankshaft.' if lay.get('damp') is not False else ' and turns with it.')
        q={'id':'damper','name':'Crank pulley','text':dm,'shows':'belt'}
        if v.get('damper_facts'): q['facts']=v['damper_facts']
        parts.insert(at+2,q)
    D=[x for x in e.get('doubts',[]) if 'plan of the belts' not in x and x!=v.get('note')]
    if v.get('how')=='like': D.append('We have not found a plan of the belts of this engine, so they are drawn like those of the '+v['of']+'.')
    if v.get('how')=='usual': D.append('We have not found a plan of the belts of this engine. The drawing shows the usual layout of its time; what the belts turn depends on the car and its options.')
    if v.get('note'): D.append(v['note'])
    e['doubts']=D; s=e.setdefault('sources',[]); s+=[x for x in v.get('sources',[]) if x not in s]
    after=json.dumps(e,ensure_ascii=False)
    if after!=before:
        n+=1; raw=open(f).read(); ind=1 if raw.startswith('{\n "') else 2 if raw.startswith('{\n  "') else None
        fd,tmp=tempfile.mkstemp(dir=P+'engines',suffix='.tmp'); open(fd,'w').write(json.dumps(e,ensure_ascii=False,indent=ind)+('\n' if raw.endswith('\n') else '')); os.replace(tmp,f); os.chmod(f,0o644)
print('changed',n,'of',len(d['engines']))
