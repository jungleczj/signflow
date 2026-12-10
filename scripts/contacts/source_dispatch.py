"""Explicit route planning across all registered regions; never a coverage claim.

Pure planning only. Source reads use fixed_source_scan and a permission-aware
transport. Missing recipes and blocked sources retain reasons, not zero leads.
"""
from fixed_source_scan import registered_source, ScanError, _recipe

RULES=frozenset(('austin-pr-new-storefront-v1','seattle-complete-submittal-storefront-v1','nyc-initial-storefront-v2','la-submitted-new-storefront-v1','raleigh-first-tenant-fitout-v1','fargo-open-commercial-storefront-v1','fargo-open-commercial-storefront-v2','nola-submitted-storefront-v1'))


def discovery_plan(registry, *, region_key=None, mode='ACTIVE'):
    if not isinstance(registry,dict) or any(not isinstance(registry.get(key),list) for key in ('regions','sources','routes','fieldMappings')):
        raise ValueError('SOURCE_REGISTRY_INVALID')
    regions=registry['regions'];by_region={row['id']:row for row in regions};by_source={row['id']:row for row in registry['sources']}
    latest={}
    for source in registry['sources']:
        if type(source.get('version')) is not int or source['version']<1:raise ValueError('SOURCE_VERSION_INVALID')
        if source['key'] not in latest or source['version']>latest[source['key']]['version']:latest[source['key']]=source
    selected={row['id'] for row in regions}
    if region_key:
        root=[row for row in regions if row['key']==region_key]
        if len(root)!=1:raise ValueError('REGION_NOT_REGISTERED')
        selected={root[0]['id']}
        for _ in range(len(regions)):
            children={row['id'] for row in regions if row.get('parentId') in selected}
            if children<=selected:break
            selected|=children
    output=[]
    for region in regions:
        if region['id'] not in selected or region['type']=='COUNTRY':continue
        source_keys=set()
        for route in registry['routes']:
            if route.get('regionId')==region['id'] and route.get('purpose')=='DISCOVER' and route.get('sourceId') in by_source:
                source_keys.add(by_source[route['sourceId']]['key'])
        targets=[]
        for key in sorted(source_keys):
            source=latest[key];outcome='READY_TO_READ'
            try:
                if source.get('kind')=='ISSUED_PERMIT':raise ScanError('ISSUED_ONLY_SOURCE')
                if source.get('kind')!='APPLICATION':raise ScanError('APPLICATION_RECORD_SOURCE_NOT_CONFIGURED')
                # Permission and lifecycle are checked before accepting a recipe.
                if source.get('status') not in (('ACTIVE',) if mode=='ACTIVE' else ('VERIFIED','ACTIVE')):raise ScanError('SOURCE_NOT_ACTIVE')
                if source.get('permission') not in ('PUBLIC_READ','APPROVED'):raise ScanError('SOURCE_PERMISSION_REQUIRED')
                candidate=registered_source(registry,region_key=region['key'],source_key=key)
                _recipe(candidate,mode)
                if candidate['configuration'].get('candidateRule') not in RULES:raise ScanError('QUALIFICATION_RULE_NOT_CONFIGURED')
            except ScanError as error:outcome=str(error)
            targets.append({'sourceKey':key,'sourceVersion':source['version'],'outcome':outcome})
        output.append({'regionKey':region['key'],'regionType':region['type'],'targets':targets,'outcome':'READY_TO_READ' if any(row['outcome']=='READY_TO_READ' for row in targets) else 'SOURCE_REQUIRES_WORK' if targets else 'NO_DISCOVERY_ROUTE'})
    ready=sum(row['outcome']=='READY_TO_READ' for region in output for row in region['targets'])
    return {'regionCount':len(output),'readyTargets':ready,'allRegionsRunnable':bool(output) and all(row['outcome']=='READY_TO_READ' for row in output),'mode':mode,'regions':output}
