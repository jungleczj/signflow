import unittest
from austin_site_review import street_parts, match_site, locator_url


def feature(lat=30.25):
    return dict(attributes=dict(PLACE_ID=99,FULL_STREET_NAME='100 EXAMPLE DR',CITY='AUSTIN',STATE='TX'),
                geometry=dict(x=-97.75,y=lat))


class SiteReviewTests(unittest.TestCase):
    def setUp(self):
        self.row=dict(project_name='100 EXAMPLE DR BLDG A UNIT 102',location=dict(type='Point',coordinates=[-97.75,30.25]))
        self.data=dict(spatialReference={'wkid':4326},features=[feature()])

    def test_only_explicit_components_with_official_point(self):
        self.assertEqual(street_parts(self.row['project_name']),('100 EXAMPLE DR','A','102'))
        proof=match_site(self.row,self.data)
        self.assertEqual(proof['unit'],'102')
        self.assertEqual(proof['building'],'A')
        self.assertEqual(proof['address'],'100 EXAMPLE DR BLDG A')
        self.assertEqual(proof['distanceMeters'],0)
        self.assertIsNone(street_parts('100 EXAMPLE DR 123'))
        self.assertIsNone(street_parts('100 EXAMPLE DR STORE'))
        self.assertIsNone(street_parts('100 1/2 EXAMPLE DR'))
        self.assertIsNone(street_parts('100 EXAMPLE DR UNIT X\' OR 1=1'))

    def test_incomplete_ambiguous_and_wrong_coordinates_do_not_match(self):
        for changes in (dict(exceededTransferLimit=True),dict(error={}),dict(features=[]),
            dict(features=[feature(),feature()]),dict(features=[feature(30.26)]),dict(spatialReference={'wkid':3857})):
            self.assertIsNone(match_site(self.row,{**self.data,**changes}))
        for k,v in [('CITY','OTHER'),('STATE','CA'),('FULL_STREET_NAME','100 OTHER DR')]:
            f=feature();f['attributes'][k]=v
            self.assertIsNone(match_site(self.row,{**self.data,'features':[f]}))
        for xy in ([0,0],['x','y'],[float('nan'),0],[],[True,False]):
            self.assertIsNone(match_site({**self.row,'location':dict(type='Point',coordinates=xy)},self.data))

    def test_street_only_query_and_no_user_supplied_endpoint(self):
        from urllib.parse import parse_qs,urlsplit
        url=locator_url([self.row,self.row])
        self.assertEqual(urlsplit(url).hostname,'maps.austintexas.gov')
        self.assertEqual(parse_qs(urlsplit(url).query)['where'],["FULL_STREET_NAME IN ('100 EXAMPLE DR')"])
        with self.assertRaises(ValueError):locator_url([dict(project_name='NOT AN ADDRESS')])

    def test_malformed_features_fail_closed(self):
        for change in (dict(spatialReference=True),dict(features=[None]),dict(features=[{}]),
                       dict(features=[dict(feature(),geometry='invalid')])):
            self.assertIsNone(match_site(self.row,{**self.data,**change}))

    def test_historical_permit_requires_the_full_parcel_site_and_unambiguous_point(self):
        from austin_site_review import match_parcel, parcel_url
        row=dict(self.row,appraisal_id='0123456789')
        addr=dict(tcad_id='0123456789',original_address1=row['project_name'],original_city='AUSTIN',
                  original_state='TX',latitude='30.25001',longitude='-97.75001',records='1')
        self.assertEqual(match_parcel(row,[addr])['unit'],'102')
        self.assertEqual(match_parcel(row,[addr])['address'],row['project_name'])
        self.assertEqual(match_parcel(row,[addr])['coordinateCheck'],'WITHIN_60M')
        self.assertEqual(match_parcel(row,[dict(addr,latitude=None,longitude=None)])['coordinateCheck'],'REFERENCE_MISSING')
        for key,val in [('tcad_id','1234567890'),('original_city','OTHER'),('original_state','CA'),
                        ('original_address1','100 EXAMPLE DR'),('original_address1','100 EXAMPLE DR BLDG A UNIT 3'),
                        ('latitude','30.33'),('longitude','-98.35'),('latitude','NaN'),('longitude',False),('latitude',None)]:
            changed=dict(addr,**{key:val})
            self.assertIsNone(match_parcel(row,[changed]))
        self.assertIsNone(match_parcel(row,[addr,dict(addr,latitude='30.33')]))
        self.assertIsNone(match_parcel(row,[addr]*1000))
        self.assertIsNone(match_parcel(row,[dict(addr,records='0')]))
        self.assertNotIn('phone',parcel_url([row]))
        with self.assertRaises(ValueError):parcel_url([dict(row,appraisal_id="x'")])

    def test_reviewed_parcel_source_is_only_for_site_and_respects_latest_version(self):
        from austin_site_review import parcel_source, PARCEL_KEY, PARCEL_ENDPOINT, PARCEL_PERMISSION
        src=dict(id=22,key=PARCEL_KEY,version=2,kind='ISSUED_PERMIT',status='VERIFIED',permission='PUBLIC_READ',
                 permissionUrl=PARCEL_PERMISSION,endpoint=PARCEL_ENDPOINT,configuration={'siteRule':'austin-pr-parcel-site-v1'})
        reg=dict(sources=[src],routes=[dict(regionId=4,purpose='IDENTITY',sourceId=22)])
        self.assertEqual(parcel_source(reg,4),src)
        with self.assertRaises(ValueError):parcel_source(reg,2)
        for delta in ({'permission':'REVIEW_REQUIRED'},{'status':'PAUSED'},{'configuration':{}},{'kind':'APPLICATION'},
                      {'endpoint':'https://example.org/secret'}):
            with self.assertRaises(ValueError):parcel_source(dict(reg,sources=[src,dict(src,version=3,**delta)]),4)
