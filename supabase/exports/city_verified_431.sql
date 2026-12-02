-- 431 CITY_VERIFIED rows exported from app.sign_code_city_metric_archive
-- Re-runnable seed: on conflict updates the existing jurisdiction row.
-- Source filter: metric_origin = 'CITY_VERIFIED'

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AK:CITY:ANCHORAGE:GENERAL', 'Anchorage municipality', 'AK', 'CITY_VERIFIED', '20 sq ft', '15 ft', 'Permit required', 'One electronic changeable copy building sign per 300 linear feet of frontage is permitted up to a maximum size of 20 square feet per sign.', 'Sign area proportions: For any freestanding sign greater than 15 feet in height but less than 20 feet, the horizontal portion (width) of the face shall not exceed four times the h', '2019-95(S), § 6, 2-12-19) 21.15.040 - Procedure for obtaining sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14096', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:BOAZ:GENERAL', 'Boaz city', 'AL', 'CITY_VERIFIED', '300 sq ft', '40 ft', 'Permit required', 'which exceeds 300 square feet of sign area is permitted closer than 1,000 feet to any other off-premises sign larger than 300 square feet of sign area.', 'Off-premise signs may not exceed 40 feet in height from the surface of the street nor 700 square feet in area per sign face..', 'Actions requiring a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14105', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:CLANTON:GENERAL', 'Clanton city', 'AL', 'CITY_VERIFIED', '672 sq ft', '65 ft', 'Permit required', 'The copy (viewing) area of the billboard shall not exceed 672 square feet; typically, 14 feet by 48 feet.', 'The total height of the billboard, including the pole and/or other attachments, shall not exceed 65 feet.', 'Except as otherwise provided, the following signs are exempt from sign permit requirements and from the provisions of this ordinance, subject however, to meeting all applicable regulation', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14104', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:DOTHAN:GENERAL', 'Dothan city', 'AL', 'CITY_VERIFIED', '24 sq ft', '65 ft', 'Permit required', 'Wall signs may not exceed five percent of the façade area or 24 square feet whichever is smaller.', '(2) The height of off-premise signs may not exceed 65 feet from the base of the sign.', 'The following signs may be erected without a sign permit and are not included in the determination of allowable numbers, type, area, illumination of signs, etc.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14098', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:HEFLIN:GENERAL', 'Heflin city', 'AL', 'CITY_VERIFIED', '128 sq ft', '14 ft', 'Permit required', 'Maximum cumulative sign area of all wall signs on a single building: 128 square feet, or not more than 60 percent of the surface area of an affected wall.', 'Maximum sign height, including the supporting structure and sign face: 14 feet along a street in a residential zoning district (R-1, R-2, R-3, and MHP), 25 feet in all other districts.', 'A sign made exempt from a sign permit, in accordance with subparagraph §7.02.01 (signs exempt from sign permits) of this section.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14099', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:HUNTSVILLE:GENERAL', 'Huntsville city', 'AL', 'CITY_VERIFIED', '40 sq ft', '35 ft', 'Permit required', '(c) The maximum sign area of any monument or ground sign shall be 40 square feet.', 'Such sign shall not exceed 250 square feet in sign area or 35 feet in height.', 'Such attached signs shall require a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14100', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:JACKSONVILLE:GENERAL', 'Jacksonville city', 'AL', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'The billboard sign area shall not exceed 300 square feet with a maximum sign area height of ten feet and a maximum sign area length of 30 feet, inclusive of any border and trim on t', 'The billboard sign area shall not exceed 300 square feet with a maximum sign area height of ten feet and a maximum sign area length of 30 feet, inclusive of any border and trim on the sign face, but excluding any embellishment on and cut-ou', 'Signs allowed without a sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14103', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:MONTGOMERY:GENERAL', 'Montgomery city', 'AL', 'CITY_VERIFIED', '15 sq ft', '3 ft', 'Permit required', 'e the main entrance of the building, in which case multiple blade signs shall be stacked one above the other, not to exceed 15 square feet per sign, or ii.', 'in height, and band signs, which may be up to 3 ft. in height by any length.', 'A business owner in an entertainment district shall apply for a portable sign permit with the city department of development.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14097', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:MOODY:GENERAL', 'Moody city', 'AL', 'CITY_VERIFIED', '48 sq ft', '30 ft', 'Permit required', 'X, § 5.00 Such sign shall not exceed 48 square feet in sign face area and shall be located no closer than the property line.', 'A permanent, on premises, pole-mounted sign, either illuminated or non-illuminated, shall not exceed 100 square feet in sign are and shall not exceed a maximum of 30 feet in height from the ground level to the highest point on the sign.', 'Except as may be otherwise provided for elsewhere in this ordinance, the following signs are exempt from the sign permit requirements and the provisions of this ordinance, subject to meeting all the applicable regulations, codes a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14102', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:PRATTVILLE:GENERAL', 'Prattville city', 'AL', 'CITY_VERIFIED', '100 sq ft', '100 ft', 'Permit required', '3) The maximum sign area for freestanding signs is calculated at one square foot per linear foot of street frontage up to a total sign area of 100 square feet.', 'The overall height of the sign may not exceed 100 feet.', 'All applicable fees must be provided with each Sign Permit application..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14101', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AL:CITY:SHEFFIELD:GENERAL', 'Sheffield city', 'AL', 'CITY_VERIFIED', '32 sq ft', '15 ft', 'Permit required', 'Signs are limited to three signs per site and six square feet per side if in a residential district, or 32 square feet per side if in any other district.', 'The height of a freestanding sign shall not be higher than 15 feet.', 'Exempt signs are allowed without a sign permit and are not to be included in determinations of the allowable numbers, type and area of signs that require a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14106', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:CABOT:GENERAL', 'Cabot city', 'AR', 'CITY_VERIFIED', '50 sq ft', '8 ft', 'Permit required', '**Size**: The maximum sign area of the electronic portion of an electronic message sign shall not exceed 50 square feet.', 'Height (max) in R-4M, R-4H, and R-5 = 8 feet **Limitations:** Single Tenant Pylon Signs are prohibited for Multi-Tenant buildings.', '4.14.8 Temporary Signs Allowed—Sign Permit Required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14109', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:FORT_SMITH:GENERAL', 'Fort Smith city', 'AR', 'CITY_VERIFIED', '35 sq ft', '45 ft', 'Permit required', 'e permitted to be erected closer than 1,000 feet from an existing outdoor advertising sign structure which is larger than 35 square feet in sign area.', '(i) No outdoor advertising sign shall be permitted to be erected unless it has a minimum height at the lowest portion of the face surface of the sign of at least 13 feet and has a maximum height at the tallest point on the face surface of 4', 'After obtaining an appropriate sign permit from the city, signs may be installed so that a portion of the sign occurs in the air space of a public right', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14399', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:HOT_SPRINGS:GENERAL', 'Hot Springs city', 'AR', 'CITY_VERIFIED', '300 sq ft', '35 ft', 'Permit required', '(2) *Area of sign face.* The area of a single face of an offsite sign shall not exceed 300 square feet.', '(1) No offsite sign, shall exceed 35 feet in height above the surrounding grade.', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14400', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:LITTLE_ROCK:GENERAL', 'Little Rock city', 'AR', 'CITY_VERIFIED', 'Wall or mansard signs not to exceed 10% in aggregate sign area of that occupancy''s facade area (in lieu of one alternati', '36 feet', 'Permit required', 'Wall or mansard signs not to exceed ten (10) percent in aggregate sign area for that occupancy''s facade area.', 'Such sign shall not exceed a height of thirty-six (36) feet.', 'Unless otherwise provided by this chapter, all signs shall require permits and payment of fees as described in this section. No permit is required for the maintenance of a sign or for a change of copy on painted, printed or manual changeable copy signs.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ar/little_rock/codes/code_of_ordinances?nodeId=COOR_CH36ZO_ARTXSI', '14064', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:SEARCY:GENERAL', 'Searcy city', 'AR', 'CITY_VERIFIED', '32 sq ft', '50 ft', 'Permit required', 'Signs larger than two square feet but not larger than 32 square feet may be permitted for apartment buildings, schools, churches, hospitals, parks, farms, and other uses approved', 'The maximum height of a pole sign shall be 35 feet except that pole signs located within 150 feet of the Highway 67/167 Freeway right-of-way may be a maximum 50 feet in height.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14108', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:SPRINGDALE:GENERAL', 'Springdale city', 'AR', 'CITY_VERIFIED', '32 sq ft', '40 ft', 'Permit required', 'The sign area shall not exceed 32 square feet.', 'Sign height shall not exceed 40 feet; b.', 'l be removed within one weekday, whether or not appeal is taken from the determination and whether or not any sign permit has been revoked.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14110', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:TEXARKANA:GENERAL', 'Texarkana city', 'AR', 'CITY_VERIFIED', '400 sq ft', '32 ft', 'Permit required', 'd on the same outdoor advertising structure (billboard), provided the total area of such series of signs does not exceed 400 square feet.', '*Trailerable sign* means any sign not exceeding 32 feet in billboard area and constructed as a part or attached to a trailer and can be towed behind a motor vehicle.', '*Sign identification* means every sign or other advertising structure hereafter registered shall show the sign permit number in a conspicuous place thereon which is visible to the city inspector and is readable by the inspector', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14107', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AR:CITY:WEST_MEMPHIS:GENERAL', 'West Memphis city', 'AR', 'CITY_VERIFIED', '16 sq ft', '40 ft', 'Permit required', 'Display surface area of such signs shall not exceed 16 square feet.', 'For any sign located closer to the street right-of-way than 40 feet, the maximum height is reduced one-half foot for each foot of setback less than 40 feet.', 'defined in this chapter, except as exempted under section 111-9, 111-10 or 111-11, without first obtaining a sign permit from the code enforcement officer and payment of the fee as required by this section.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14401', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:CHANDLER:GENERAL', 'Chandler city', 'AZ', 'CITY_VERIFIED', 'C-2 Community Commercial: 2 sq ft per linear foot of business frontage, 200 sq ft max. (C-1: 1 sq ft/ft; C-3: 2 sq ft/ft', 'Freestanding monument sign typically 6 ft; for shopping centers/multi-user sites max 6 ft, up to 10 ft (14 ft at corner ', 'Permit required', 'Wall signs shall not exceed two (2) square feet in area for each linear foot of business frontage. Said signs shall be wall- or window-mounted, on or under an architectural projection. The sign shall not project more than two (2) feet from the building or structure to which it is', 'Maximum sign height shall not exceed six (6) feet, except as provided below:', 'Unless specifically exempted herein, no sign shall be erected, installed, enlarged or maintained without first obtaining a permit from the City as herein provided.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/az/chandler/codes/code_of_ordinances?nodeId=PTVIPL_CH39SICO', '14065', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:GLENDALE:GENERAL', 'Glendale city', 'AZ', 'CITY_VERIFIED', 'General Commercial: 2 sq ft per 1 linear foot of business frontage or 50 sq ft, whichever is greater; max 150 sf for bus', 'Freestanding monument: 14 ft along Major Arterial Roads and Parkways; 10 ft along Arterial Roads; 8 ft along all other r', 'Permit required', 'General Commercial and Public/Semi-Public | 2 square feet per 1 linear foot of business frontage or 50 square feet, whichever is greater.** Maximum square feet based on business square footage: 150 sf maximum signage for businesses <20,000 sf; 250 sf maximum signage for businesse', 'Placed along Major Arterial Roads and Parkways (including Bell Road and Grand Avenue): Fourteen (14) feet.', 'All required permits shall be obtained prior to erecting, placing, constructing, altering, or changing the copy on any sign within the City except as specifically identified in this Section.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/az/glendale/codes/code_of_ordinances?nodeId=PTIICOOR_CH35UNDECO_ART4GEDERE_35.4.300SI', '14066', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:GLOBE:GENERAL', 'Globe city', 'AZ', 'CITY_VERIFIED', '32 sq ft', '16 ft', 'Permit required', 'The maximum area of a freestanding sign shall be 32 square feet.', 'No such sign shall be closer than eight feet to ground level or 16 feet in height.', '(13) No sign permit shall be issued for outdoor advertising signs (billboards).', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14112', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:MESA:GENERAL', 'Mesa city', 'AZ', 'CITY_VERIFIED', 'In NC, LC, GC, PS, PEP, LI, GI, HI: 2 sq ft of sign area per front foot of building occupancy; max area per sign 160 sq ', '12 feet (standard detached sign in NC, LC, GC, PS, PEP, LI, GI, HI). Optional allowance permits one sign up to 14 feet.', 'Permit required', '80-feet or Less (2) | 2 signs | 2 sq. ft. of sign area per front foot of building occupancy | 160 sq. ft.', '1 sq. ft. of sign area per lineal foot of street frontage | 12-feet | 80 sq. ft.', 'A sign permit is not required for the following signs or defined actions if such sign or action complies with the provisions of this Sign Ordinance. (Note: An electric permit is still required for any exterior electric signs.)', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/az/mesa/codes/code_of_ordinances?nodeId=COOR_TIT11ZOOR_ART5SIOR', '14067', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:SAFFORD:GENERAL', 'Safford city', 'AZ', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', 'Size: shall not exceed 12 square feet in sign area.', 'Freestanding directory signs under 20 feet in height shall not exceed 12 square feet in sign area for each business so identified and free standing directory signs 20 feet and above in height shall not exceed 20 square feet in sign area for', 'In the event that a sign does not exceed 12 square feet in sign area, a sign permit shall not be required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14111', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:AZ:CITY:SCOTTSDALE:GENERAL', 'Scottsdale city', 'AZ', 'CITY_VERIFIED', 'Category C (commercial districts): 1.5 sq ft of sign area for every 1 linear foot of the longest business front; busines', 'Commercial (Category E): monument sign 5 feet; mid-size monument 6-12 feet; tower sign up to 15-25 feet depending on gro', 'Permit required', 'Category C 2 | 1.5 square feet of sign area for every 1 linear foot of the longest business front | N/A | 1 square foot for each 1 lineal foot of business front, not to exceed maximum sum total of the business | 1.5 square feet for each 1 lineal foot of business front, not to exc', 'Arterial or Collector | Equal to, or greater than, 300 feet | 1 | 25 feet | 120 sqft | 2 | 12 feet | 60 sqft | 1 | 5 feet | 24 sqft | 1 | 5 feet | 24 sqft', 'Except as provided below, a sign permit shall be required before the erection, re-erection, construction, alteration, placing, or installation of all signs regulated by this ordinance.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/az/scottsdale/codes/code_of_ordinances?nodeId=VOLII_APXBBAZOOR_ARTVIIISIRE', '14068', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:BRISBANE:GENERAL', 'Brisbane city', 'CA', 'CITY_VERIFIED', '100 sq ft', '4 ft', 'Permit required', '| Figure 17.36.020A-2 *Maximum Total Sign Area Computed by Frontage* Maximum Sign Area = 100 sq. ft. 436e (Brisbane 5/96) Figure 17.36.020B Determination of Sign Area wall sign wall sign area (includes sign fra', 'Freestanding signs shall not exceed 4 feet in height.', 'Application for a sign permit or approval of a sign program shall be made to the department of building and planning in accordance with Sec', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14116', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:CALIMESA:GENERAL', 'Calimesa city', 'CA', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'Off-site directional signs shall not exceed 32 square feet in surface area per side.', 'Off-site directional signs shall not exceed an overall height of 10 feet.', 'No sign permit shall be issued under this section unless a sign proposal complies with all other applicable laws and ordinan', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/CA4374', '14055', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:CHOWCHILLA:GENERAL', 'Chowchilla city', 'CA', 'CITY_VERIFIED', '600 sq ft', '5 ft', 'Permit required', 'per acre of site area in use, whichever is greater, to a maximum of 600 sq. ft. of sign face.', 'First sign maximum 5 feet high, all other signs maximum 2 feet high.', 'Temporary signs shall require a temporary sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14117', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:CLOVIS:GENERAL', 'Clovis city', 'CA', 'CITY_VERIFIED', '136 sq ft', '6 ft', 'Permit required', 'This sign area may be combined with the main dealership sign (maximum 136 square feet).', '• The sign height of the monument sign(s) shall not exceed 6 feet (with a 2-foot base).', 'The consent shall be filed with the Director before issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/CL4388', '14054', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:FONTANA:COMMERCIAL_WALL', 'Fontana', 'CA', 'CITY_VERIFIED', '1 sq ft / frontage ft', 'At/below eave line', '$105 + $71', '<100 ft: cap 100 sq ft · ≥100 ft: cap 150 sq ft', 'Letter-height rules apply', 'Wall permit + issuance · Extra fees apply', 'MUNICIPAL_CONDITIONAL', 'https://fontana.legistar.com/LegislationDetail.aspx?GUID=657B18C5-3186-4163-992B-C5DBF22FCA61&ID=7642599&Options=&Search=', '14046', '2026-11-30 03:56:03.91+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:FONTANA:GENERAL', 'Fontana city', 'CA', 'CITY_VERIFIED', 'Business frontage <100 ft: 1 sf per lineal foot of business frontage up to 100 sf. Business frontage 100 ft or more: 1 s', 'Monument sign: 6 ft (includes decorative base and cap). Pylon sign: 25 ft (includes decorative base and cap)', 'Permit required', 'Business frontages less than 100 ft: 1 sf of sign area per lineal foot of business frontage up to 100 sf Business frontages 100 ft or more: 1 sf of sign area per lineal foot of business frontage up to 150 sf of combined primary and optional secondary wall sign areas per business ', 'c. Monument sign | 1 for each 200 ft (lineal) of street frontage | 45 sf | 6 ft (includes decorative base and cap)', 'A design review permanent sign approval is required to erect, move, alter, replace, suspend, display, or attach a permanent sign (general sign, freeway sign, and electronic message sign), unless otherwise specified in this article.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ca/fontana/codes/zoning_and_development_code?nodeId=CH30ZODECO_ARTXIISIRE', '14069', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:GRAND_TERRACE:GENERAL', 'Grand Terrace city', 'CA', 'CITY_VERIFIED', '24 sq ft', '50 ft', 'Permit required', 'The sign area for each sign shall not shall not exceed 24 square feet and the top of the sign shall not be placed higher than eight feet above grade.', '"Freeway sign" means a freestanding sign between 50 feet and 100 feet in height located within 250 feet of the right-of-way of Interstate 215.', '"Exempt sign" means a sign which is not subject to a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14402', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:HOLLISTER:GENERAL', 'Hollister city', 'CA', 'CITY_VERIFIED', '40 sq ft', '10 ft', 'Permit required', 'The following sign shall be permitted: A maximum of eight feet in height, 40 square feet, lighted ground sign.', 'street frontage (maximum 200 SF) | Maximum Size Awning/Canopy/Wall Signs | 200 SF (20 Foot Maximum Placement Height) | Maximum Size Blade/Projecting Signs | 2 SF Per Sign Face Non-illuminated (20 Foot Maximum Placement Height) | Maximum Siz', 'Sign Permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14119', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:IONE:GENERAL', 'Ione city', 'CA', 'CITY_VERIFIED', '40 sq ft', '20 ft', 'Permit required', 'r board sign shall be permitted for each drive-in or drive-through establishment, provided that the sign does not exceed a maximum of 40 square feet in sign area and that the sign be limited in height to eight feet.', 'The maximum height of the sign shall be 20 feet.', '228 §4, 1981) 17.10.090 Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14113', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:MODESTO:GENERAL', 'Modesto city', 'CA', 'CITY_VERIFIED', '2 sq ft per linear foot of building frontage', 'Business freestanding sign (single parcel, C-2): 6 ft up to 100 ft frontage, 8 ft (100-200 ft), 12 ft (200-400 ft), up t', 'Permit required', 'Wall (includes canopy) | No limitation on number | 2 sf per linear foot of building frontage | Ridgeline of the roof, parapet or wall of which the sign is to be affixed.', 'Up to 100 ft frontage | 24 sf plus 4 sf for street address | 6 ft', 'No person shall install, alter, or relocate any sign within the City without first obtaining a sign permit from the Chief Building Official, except as follows.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ca/modesto/codes/code_of_ordinances?nodeId=TIT10ZORE_CH6SI', '14070', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:PALMDALE:GENERAL', 'Palmdale city', 'CA', 'CITY_VERIFIED', '675 sq ft', '40 ft', 'Permit required', 'The maximum sign area of a single-face DAD is 675 square feet and 1,350 square feet for a double-face DAD.', 'The maximum sign height is 40 feet;', 'Signs constructed as a part of this Section shall be allowed without the requirement of a sign permit in all zones, except that electronic reader boards and digital advertising displays are not allowed in reside', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/PA4578', '14056', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:RICHMOND:GENERAL', 'Richmond city', 'CA', 'CITY_VERIFIED', '16 sq ft', '6 ft', 'Permit required', 'ic, or assembly uses, permanent, non-illuminated signs, provided that the total sign area for all signs shall not exceed 16 square feet; and no sign shall exceed 6 feet in height.', 'At the entrance to a subdivision, permanent, freestanding signs, provided that the total sign area for all freestanding signs shall not exceed 20 square feet per subdivision; and no freestanding sign shall exceed 6 feet in height.', '*Exempt sign.* A sign which may be legally displayed, erected or maintained, but is not subject to a sign permit requirement.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14120', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:SANTA_ROSA:GENERAL', 'Santa Rosa city', 'CA', 'CITY_VERIFIED', '200 sq ft', '8 ft', 'Permit required', 'The maximum total sign area for identification signs shall not exceed 200 square feet.', 'Table 3-11 - WAYFINDING SIGN DIMENSIONS | Sign Post | Sign Plaque | Font Size | Maximum of 8 feet in height unless placed on an approved City street furnishing | Maximum of 12-inches in height by 24-inches i', 'Sign Permit requirements..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14403', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:SEASIDE:GENERAL', 'Seaside city', 'CA', 'CITY_VERIFIED', '32 sq ft', '14 ft', 'Permit required', 'Signs advertising land subdivisions in any zone shall be limited to one two-sided sign of 32 square feet in area placed at a right angle to the street, or two one-sided signs of 32 square feet in area each facing t', 'The top of a projecting sign shall not exceed the lesser of 14 feet, eave height, parapet height, or sill height of a second-floor window.', 'A temporary sign permit may be issued for not less than two consecutive days, up to 30 days.', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/SE4632', '14057', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:SONORA:GENERAL', 'Sonora city', 'CA', 'CITY_VERIFIED', '25% of facade', '6 ft', 'Permit required', '| Area: Not to exceed 25% of the window surface upon which sign is mounted 25% cover sign maximum | Area: Up to 25 square feet of sign area, maximum Number: One sign per parcel.', 'Projecting Signs | Area: 35 feet, maximum Height: 6 feet, maximum No closer than five feet to property line or driveway.', 'The Community Development Director may approve minor revisions to an approved Master Sign Program with a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14118', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:STOCKTON:GENERAL', 'Stockton city', 'CA', 'CITY_VERIFIED', '32 sq ft', '75 ft', 'Permit required', 'Maximum sign area is limited to 32 square feet.', '(B) The height of a freeway-oriented sign shall not exceed 35 feet above the height of the freeway road surface (excluding access ramps) as measured at the point nearest to the proposed sign, and shall not exceed a maximum overall height of', '**Sign Permits Required.** To ensure compliance with the regulations of this chapter, a sign permit from the Building Division shall be required in order to erect, move, alter, or reconstruct any permanent or', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14114', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:VACAVILLE:GENERAL', 'Vacaville city', 'CA', 'CITY_VERIFIED', '300 sq ft', '10 ft', 'Permit required', 'The total sign area shall be one square foot of sign area per lineal foot of building frontage, up to a maximum of 300 square feet for all signs.', 'The maximum sign height shall be 10 feet.', 'The following signs require a sign permit: A.', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/VA4679', '14058', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CA:CITY:YREKA:GENERAL', 'Yreka city', 'CA', 'CITY_VERIFIED', '50 sq ft', '100 ft', 'Permit required', 'FOOD 15'' MINIMUM OVER DRIVEWAY GROUND Sign is required to be contained within property line Property Line Maximum Area of Sign Face(s): | Street frontage less than 100 feet: No Pole Signs permitted | Street frontage 100-150 feet = 50 square', 'FOOD 15'' MINIMUM OVER DRIVEWAY GROUND Sign is required to be contained within property line Property Line Maximum Area of Sign Face(s): | Street frontage less than 100 feet: No Pole Signs permitted | Street frontage 100-150 feet = 50 square', 'No sign shall be authorized, constructed, placed, maintained, altered or moved except in conformity with this title and without first obtaining a sign permit where required, paying the fees prescribed therefor and otherwise complying with a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14115', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:DENVER:GENERAL', 'Denver city', 'CO', 'CITY_VERIFIED', 'Multi-tenant lots: 1.5 sq ft of sign area per linear foot of the building frontage that tenant occupies, for the first 2', 'Ground signs 32 ft; arcade signs 20 ft; wall and window signs up to the roof line.', 'Permit required', 'For each use by right, 1.5 square feet of sign area for each linear foot of that portion of building frontage occupied by the use by right, for the first 200'' of building frontage, then 1 square foot of sign area for each linear foot of building frontage thereafter.', 'Arcade signs: 20''. Ground signs: 32''. Wall or window signs: The roof line of the building to which the sign is attached.', 'Upon application to and issuance of a zoning permit, the following signs may be erected and maintained in all zone districts.', 'MUNICIPAL_CONDITIONAL', 'https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Community-Planning-and-Development/Denver-Zoning-Code', '14071', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:FORT_MORGAN:GENERAL', 'Fort Morgan city', 'CO', 'CITY_VERIFIED', '16 sq ft', '4 ft', 'Permit required', 'Sign Area | 16 square feet | 16 square feet | 8 square feet | 8 square feet | Max.', 'Sign Height | 4 feet | Not to exceed the maximum height allowed for Primary Freestanding Sign | 4 feet | 4 feet | Min.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14404', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:GRAND_JUNCTION:GENERAL', 'Grand Junction city', 'CO', 'CITY_VERIFIED', '100 sq ft', '12 ft', 'Permit required', '(c) Sign face for freestanding and flush wall signs shall not exceed 100 square feet per sign.', '(b) Freestanding signs shall not exceed 12 feet in height from finished grade.', '(a) A banner permit shall be required prior to any use of wind driven signs or banners.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14405', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:GREELEY:GENERAL', 'Greeley city', 'CO', 'CITY_VERIFIED', '24 sq ft', '200 ft', 'Permit required', 'Construction site signs on nonresidential zoned properties with less than 200 feet of lot frontage shall not exceed 24 square feet of sign area per face and eight feet in height; 3.', '| See subsection 24-905.d | 1 sign where lot frontage is greater than or equal to 200 ft., but less than 500 ft.', 'The following signs are exempt from the sign permit process provided the sign meets all other applicable requirements of this chapter and any other applicable bu', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14121', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:MONTE_VISTA:GENERAL', 'Monte Vista city', 'CO', 'CITY_VERIFIED', '150 sq ft', '12 ft', 'Permit required', 'per linear foot of building façade not to exceed 150 sq. ft. | N/A | The sum of all wall signs on a given wall shall not exceed 5% of the wall area.', 'of frontage up to 200 square feet; 4 if off-premises sign | Maximum of eave line height or first-story eave line of multi-story building; off-premises sign maximum of 12 ft. | Permitted along with entry monument sign; can be no closer than ', '(a) Sign permit required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14406', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CO:CITY:WALSENBURG:GENERAL', 'Walsenburg city', 'CO', 'CITY_VERIFIED', '50 sq ft', '50 ft', 'Permit required', '(2) Such signs for a residential subdivision or multiple residential lots shall be limited to one sign at each entrance to the subdivision or on one of the lots to be built upon, and shall be no greater than 50 square feet.', '(4) Such signs for commercial or industrial projects shall be limited to one sign per street front, not to exceed 50 feet in height and not to exceed the roof line.', 'No sign shall be structurally altered, enlarged or relocated, except in conformity to the provisions herein, or until a proper permit, if required, has been secured.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14122', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CT:CITY:MERIDEN:GENERAL', 'Meriden city', 'CT', 'CITY_VERIFIED', '40 sq ft', '57 ft', 'Permit required', '(2) Freestanding signs may have a sign area not to exceed an aggregate of 40 square feet.', 'Each commercial or industrial establishment shall be permitted one hanging sign, which shall project not more than 60 inches over a public walkway and shall not exceed 25 square § 213-57 feet in area.', 'Application for a sign permit shall be made on a form provided by the Zoning Enforcement Officer, which application shall include necessary', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14123', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:CT:CITY:NORWALK:GENERAL', 'Norwalk city', 'CT', 'CITY_VERIFIED', '600 sq ft', '15 ft', 'Permit required', '(1) The maximum sign area for both faces of an off-premise sign shall not exceed 600 square feet.', 'The maximum height to the top of any ground sign shall not exceed 15 feet, nor shall it extend above the lowest part of the main roofline, whichever is lower.', '(12) Before any off-premises sign is constructed or relocated, a sign permit issued by the Building Inspector shall be required in addition to any required state permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14124', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:DE:CITY:DOVER:GENERAL', 'Dover city', 'DE', 'CITY_VERIFIED', '100 sq ft', '30 ft', 'Permit required', ', may be erected on the premises of any establishment conducting a special event, provided that such signs do not exceed a total of two signs with a total of 100 square feet in sign area..', '(a) Canopy sign height shall not exceed 30 feet.', 'No parking sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14125', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:BOCA_RATON:GENERAL', 'Boca Raton city', 'FL', 'CITY_VERIFIED', '24 sq ft', '12 ft', 'Permit required', 'Each ground identity sign within the DDRI shall be limited to a maximum sign area of 24 square feet and a maximum height of 5 feet.', 'n the city, including a ground sign approved as an architectural sign pursuant to section 24-50, shall exceed 12 feet in height or 72 square feet in area.', '(d) The status afforded signs under this section shall not be applicable to any sign for which no sign permit was ever issued;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14409', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:CORAL_SPRINGS:GENERAL', 'Coral Springs city', 'FL', 'CITY_VERIFIED', 'Base sign area varies by width of right-of-way in general commercial (B/GC etc.) districts: 28 sq ft (0–79 ft ROW) up to', 'Monument sign maximum height 6 feet (non-entrance median); 7 feet for a multi-tenant name monument sign; only monument s', 'Permit required', '0—79 | 1 | 12 | 28', 'B-1, B-2, B-3, MC, EC, IC, IRD, GC, P, CF-G, SU, GU | 1 per Street Frontage | 13 Inches | Min. 4 inches Max. 6 inches | *6 Feet | 7 Feet | *6 Feet | 32 Square Feet | 5 Feet*** | Yes', 'It shall be unlawful for any person to install, alter or cause to be installed or altered within the municipal limits of the city without first having obtained a permit from the city manager or their designee.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/fl/coral springs/codes/land_development_code?nodeId=CH18SI', '14072', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:GAINESVILLE:GENERAL', 'Gainesville city', 'FL', 'CITY_VERIFIED', 'Nonresidential, development two stories or less: 2 signs per tenant, length of leased space × 1.5, up to 200 sq ft max a', 'Nonresidential districts: 10 feet (primary frontage); 8 feet for secondary frontage and outparcels', 'Permit required', '2 per tenant | Length of leased space × 1.5, up to 200 max aggregate per tenant', 'Nonresidential districts | 1 primary frontage | Monument: • 32 if frontage up to 50 ft.', 'Permit required. With the exception of the signage provided for in section 30-9.5 and section 30-9.6 , it shall be unlawful to use, erect, maintain, alter, or extend any new or existing sign without first obtaining a sign permit from the city in accordance with this section.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/fl/gainesville/codes/code_of_ordinances?nodeId=PTIICOOR_CH30LADECO_ARTIXSI', '14073', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:JACKSONVILLE:GENERAL', 'Jacksonville city', 'FL', 'CITY_VERIFIED', '100 sq ft', '12 ft', 'Permit required', 'ownsized to a size that is at least 15 percent smaller than the original sign area if the remodeled sign does not exceed 100 square feet, or to a size that is at least 25 percent smaller than the original sign area if the remodeled sign exc', 'structure located in a residential zoning district and may not be located in a required front yard; (ii) The sign must be a sign, not exceeding 12 feet in height;.', 'Sign permit renewal payment as found in www.coj.net/fees, shall be made through the City of Jacksonville billing system a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14130', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:MILTON:GENERAL', 'Milton city', 'FL', 'CITY_VERIFIED', '80 sq ft', '50 ft', 'Permit required', 'Pole signs on lots with more than one tenant shall be no greater than 80 square feet in sign area.', 'The maximum height to the top of the sign shall not exceed 50 feet, excluding protrusion, from the crown of the road on which the sign faces.', 'The following signs shall be allowed without a sign permit and shall not be included in the determination of the type, number, or area of signage allowed within a zonin', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14129', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:MONTICELLO:GENERAL', 'Monticello city', 'FL', 'CITY_VERIFIED', '32 sq ft', '40 ft', 'Permit required', 's, or a business in a new location with no permanent signs, may obtain a permit for a temporary sign of up to 32 square feet in sign area or the maximum permitted sign area for any one ground mounted permanent sign for such occupant, whiche', 'districts where such signage is allowed unless expressly specified otherwise in this Code: Setback | Maximum Height of Sign Structure | Maximum Size of Sign Structure | Maximum Size of Surface Within the Structure | More than 40 feet | 20 f', '(c) *Maintenance of sign and supports.* All signs for which a permit is required by this article, including their supports, braces, guys and anchors, shall be maintained so as to present a n', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14126', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:ORLANDO:GENERAL', 'Orlando city', 'FL', 'CITY_VERIFIED', 'In commercial (AC), mixed use (MU) and industrial (I) districts: 2 sq. ft. per linear foot of ground floor tenant space ', 'Varies by road type and location. Inside Traditional City: up to 18 ft (AC districts, 4+ lane roads); Outside Traditiona', 'Permit required', 'In all commercial (AC), mixed use (MU) and industrial (I) zoning districts, and unless otherwise specified, a total sign area of two square feet is allowed for each linear foot of ground floor tenant space frontage.', 'All signs may extend up to thirty (30) feet above ground level to the top of the sign, except as otherwise limited in this Chapter.', 'Building Permit Required. Unless exempted per this Chapter, no person shall erect, alter, repair or relocate any sign without first obtaining a building permit for such work from the Building Official of the City of Orlando.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/fl/orlando/codes/code_of_ordinances?nodeId=TITIICICO_CH64SI', '14074', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:PENSACOLA:GENERAL', 'Pensacola city', 'FL', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', '**Sign area.** The sign area of any sign face shall not exceed 12 square feet.', '**Sign height.** Wayfaring signs shall have a sign height not to exceed 12 feet.', 'It shall be the responsibility of the contractor or owner requesting a sign permit to furnish two plans of sign drawn to scale, including sign face area calculations, wind load calculations an', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14127', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:PORT_ST_LUCIE:GENERAL', 'Port St. Lucie city', 'FL', 'CITY_VERIFIED', '4 sq ft', '10 ft', 'Permit required', 'Maximum sign area of 4 square feet (M) Any temporary sign in violation of this chapter.', 'All temporary signs over 9 feet tall must be set back at least 10 feet from the property line in zoning districts: RE, RS-1, RS-2, RS-3, RM-5, RM-8, RM-11, RM-15, and RMH.', '(A) Administration of sign permit applications and fees.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14407', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:QUINCY:GENERAL', 'Quincy city', 'FL', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'eal estate sign located on the premises being advertised for sale or rent, provided that each such sign shall not exceed 32 square feet in sign surface area for commercial signs and four square feet in sign surface area for residential sign', '(17) Free-standing or ground signs larger than 60 square feet in size or 20 feet in height, unless such signs were erected prior to the effective date of this division.', '(a) *Permit.* (1) A permit is required for all signs proposed to be placed, installed, constructed, erected, altered, repaired or relocated in the h', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14128', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:FL:CITY:ST_PETERSBURG:GENERAL', 'St. Petersburg city', 'FL', 'CITY_VERIFIED', '1700 sq ft', '15 ft', 'Permit required', 'A large facility sign shall not exceed 1,700 square feet per side.', '| (3) Five feet for signs that are 15 feet in height or less, but greater than ten feet in height.', 'All property owners shall obtain a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14408', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:ALBANY:GENERAL', 'Albany city', 'GA', 'CITY_VERIFIED', '25 sq ft', '25 ft', 'Permit required', 'Such sign shall not exceed a height of five feet above the grade level of the center line of the adjacent street and shall not have a sign area greater than 25 square feet.', 'ntage of 200 lineal feet or more on either an arterial or collector street, an additional double-faced ground sign shall be permitted, not to exceed 32 square feet per sign face, and no greater than 25 feet in height.', 'request a certificate of liability insurance or current occupation tax certificate prior to the issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14142', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:ATLANTA:GENERAL', 'Atlanta city', 'GA', 'CITY_VERIFIED', '35 sq ft', '20 ft', 'Permit required', 'Any such sign shall not exceed 35 square feet in sign area.', 'Height of Signs: No freestanding sign shall exceed 20 feet in height above the level of the surface of the pavement of the nearest lane of the main traveled way or 35 f', 'The following signs shall not be required to obtain a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14134', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:BAINBRIDGE:GENERAL', 'Bainbridge city', 'GA', 'CITY_VERIFIED', '240 sq ft', '40 ft', 'Permit required', '(5) The sign area of a billboard shall not exceed 240 square feet per side.', '(6) No billboard sign shall exceed 40 feet in height.', 'All signs for which a permit is required by this chapter are subject to inspection by the zoning administrator or his designee.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14143', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:BLUE_RIDGE:GENERAL', 'Blue Ridge city', 'GA', 'CITY_VERIFIED', '40 sq ft', '12 ft', 'Permit required', 'The maximum area of a ground sign shall be 40 square feet.', 'nd shall not encroach into a minimum of 60 inches of unobstructed pedestrian access along said sidewalk, Said sign must be located in front of the business served and no greater than 12 feet from the main entrance to the business served.', '(b) No person shall do any of the following without a permit, provided that no permit shall be required for any action or event sponsored by the city or the commissioner: (1) Display any signs or other matter, pro', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14410', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:CALHOUN:GENERAL', 'Calhoun city', 'GA', 'CITY_VERIFIED', '300 sq ft', '100 ft', 'Permit required', 'eling vehicles on Interstate 1-75 and shall be allowed one freestanding pole sign that is 100 feet in height, not to exceed 300 square feet.', 'r visibility by traveling vehicles on Interstate 1-75 and shall be allowed one freestanding pole sign that is 100 feet in height, not to exceed 300 square feet.', '(b) No person shall do any of the following without a permit, provided that no permit shall be required for any action or event sponsored by the city: (1) Display any advertising signs or other advertising matter,', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14139', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:CANTON:GENERAL', 'Canton city', 'GA', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'The sign size shall be limited to ten feet in height, contain no more than 32 square feet of sign area and have a brick or stone base of 18 to 24 inches in height.', 'One unlighted sign not exceeding one square foot in area and located not less than 20 feet from any property line shall be allowed.', '6) Prior to issuance of a sign permit for an electric sign, the applicant shall provide written certification from the sign manufacturer that the l', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14147', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:CARTERSVILLE:GENERAL', 'Cartersville city', 'GA', 'CITY_VERIFIED', '120 sq ft', '4 ft', 'Permit required', 'and running southwest) | One (1) sign on each property frontage with maximum 120 square feet sign area.', 'FOR RESIDENTIAL USE PROPERTIES** Property Frontage Location and Development Type | Maximum Number and Size of Sign | Maximum Height of Sign | Individual lots on all streets | One (1) freestanding sign shall be allowed on each property front', 'Sign permit fees..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14136', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:COLUMBUS:GENERAL', 'Columbus city', 'GA', 'CITY_VERIFIED', '12 sq ft', '60 ft', 'Permit required', '**Historic Commercial Uses.** Signs associated with a historic commercial use, provide the maximum sign area shall be 12 square feet.', 'In instances where the level of the highway is elevated, the maximum height of the sign and its structure shall be 60 feet above the grade level of the highway at the point nearest the sign and its structure.', '**Temporary Sign Permit Required.** A temporary sign may be erected only after obtaining a temporary sign permit from the inspections', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14138', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:CONYERS:GENERAL', 'Conyers city', 'GA', 'CITY_VERIFIED', '672 sq ft', '48 ft', 'Permit required', '(6) The maximum size for oversized signs shall be the following: No single face of an oversized sign shall exceed 672 square feet or 14 feet in height or 48 feet in length.', 'The maximum height of the entire sign including structure shall extend up to a maximum of 48 feet above the ground level at top of the sign.', 'Sign permit application..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14135', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:DALTON:GENERAL', 'Dalton city', 'GA', 'CITY_VERIFIED', '600 sq ft', '12 ft', 'Permit required', '4.6-2 The display area and trim of a billboard sign shall not exceed 12 feet in height and 50 feet in length or a display area in excess of 600 square feet.', '4.6-2 The display area and trim of a billboard sign shall not exceed 12 feet in height and 50 feet in length or a display area in excess of 600 square feet.', '8.1 Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14132', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:DOUGLAS:GENERAL', 'Douglas city', 'GA', 'CITY_VERIFIED', '36 sq ft', '20 ft', 'Permit required', '(2) Each sign area shall be no greater than 36 square feet in area.', '(6) No off-premises sign or billboard face shall exceed 20 feet in width or six feet in height, with the overall height of the sign and structure not to exceed 20 feet.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14150', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:HOGANSVILLE:GENERAL', 'Hogansville city', 'GA', 'CITY_VERIFIED', '400 sq ft', '12 ft', 'Permit required', '(d) The surface area of the sign shall not exceed 400 square feet per sign face, and not more than 800 square feet of total sign area when all sign faces are combined.', 'Monument signs shall be limited to no more than 72 square feet in area and 12 feet in height.', 'pand, relocate or substantially change a sign regulated by this article within the city, shall first obtain a sign permit and all other permits required for the desired structure in accordance with city ordinances.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14137', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:LOGANVILLE:GENERAL', 'Loganville city', 'GA', 'CITY_VERIFIED', '12 sq ft', '100 ft', 'Permit required', 'Canopy signs are restricted to one canopy sign, not to exceed 12 square feet per side facing public or private road.', 'Signs shall neither exceed 16 square feet in area nor more than six feet in height, provided that each such sign must be located at least 100 feet from any street right-of-way line.', '(a) *When required.* In addition to a building permit as may be required under the building code, a sign permit shall be obtained from the city manager or designee prior to installation, relocation, expansion, constructio', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14141', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:MANCHESTER:GENERAL', 'Manchester city', 'GA', 'CITY_VERIFIED', '50 sq ft', '10 ft', 'Permit required', ', industrial, and Mountain Springs zoning districts of the city, but no freestanding sign shall have a height greater than 25 feet above ground level or a sign area greater than 50 square feet.', 'tted on private property or within the public right-of-way, with each tenant space permitted one (1) sidewalk sign subject to the following requirements: Each sign shall not exceed 30 inches wide by 45 inches tall; Each sign must be located', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14149', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:MILLEN:GENERAL', 'Millen city', 'GA', 'CITY_VERIFIED', '30 sq ft', '24 ft', 'Permit required', 'The maximum height of the freestanding signs permitted shall be 30 square feet.', '5 | 25 | 25 | Note: (a) For locations that are situated within 500 feet of a freeway interchange, the maximum height of freestanding signs shall be 125 feet and the maximum area shall be 250 square feet (b) Maximum sign height is 24 feet, a', 'wner of a lot containing signs requiring a permit under this chapter shall, at all times, maintain in force a sign permit for such property.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14140', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:OCILLA:GENERAL', 'Ocilla city', 'GA', 'CITY_VERIFIED', '400 sq ft', '12 ft', 'Permit required', 'No freestanding sign shall be larger in area than 400 square feet per side, limit of two sign faces per travel direction.', 'The outside measurements of all such signs shall be 12 feet in height and 50 feet in length, with or without trim.', 'The Zoning Administrator shall process such sign applications and shall issue sign permits and sign permit numbers for proposed signs which comply with the requirements of this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14146', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:PENDERGRASS:GENERAL', 'Pendergrass town', 'GA', 'CITY_VERIFIED', '16 sq ft', '8 ft', 'Permit required', 'A sign permit shall be required for the following: (a) Any sign greater than 16 square feet in area; and (b) Any monument sign, regardless of area; and (c) Any sign requiring an electrical connection.', 'The maximum height of a temporary sign shall be 8 feet.', 'Sign permit required.', 'MUNICIPAL_CONDITIONAL', 'https://cityofpendergrass.net/wp-content/uploads/2026/01/Pendergrass-LUMC-Adopted-12-30-25.pdf', '14050', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:ROME:GENERAL', 'Rome city', 'GA', 'CITY_VERIFIED', '400 sq ft', '40 ft', 'Permit required', 'each sign shall be an amount equal to the ratio of 1.5 square feet per one linear foot of road frontage to a maximum of 400 square feet per sign, provided, however, that every property shall be allowed a sign with a sign area of up to 25 sq', 'The sign measured at its base shall not extend over 40 feet in height above the centerline of any adjacent road.', 'building inspector or his representative; provided, $\S$ 11-124 that no such sign shall be erected without a sign permit, even though such permit is issued at no charge.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14131', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:THOMASTON:GENERAL', 'Thomaston city', 'GA', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'Any billboard greater than 300 square feet or any stacked or side-by-side billboard.', 'Billboard display faces shall have a maximum height of ten feet and a maximum width of 30 feet.', 'A permit shall be required for all temporary signs unless otherwise exempted by subsection 98-21.9.3, stake signs, or section 98-21.4, e', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14145', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:TOCCOA:GENERAL', 'Toccoa city', 'GA', 'CITY_VERIFIED', '160 sq ft', '50 ft', 'Permit required', 'Billboard signs shall not exceed 50 feet in height or maximum surface area is 160 square feet per side.', 'Maximum height to top of billboard is 50 feet above existing road grade.', 'Door signs do not require a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14133', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:VALDOSTA:GENERAL', 'Valdosta city', 'GA', 'CITY_VERIFIED', '24 sq ft', '35 ft', 'Permit required', 'n per street frontage, each containing a maximum of two sign faces back to back, and provided as follows: (1) Maximum sign area (per face) shall be limited to six square feet in all residential districts, and 24 square feet in all nonreside', 'Unless otherwise provided, no freestanding sign shall exceed 35 feet in height.', 'Special Temporary Signs and Devices.* The following signage types shall be permitted with a special temporary sign permit for periods up to 30 days after which time said temporary sign or device must then be removed for at least 30', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14144', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:GA:CITY:WOODBURY:GENERAL', 'Woodbury city', 'GA', 'CITY_VERIFIED', '32 sq ft', '6 ft', 'Permit required', 'Each subtenant wall sign shall not exceed 32 square feet in sign face area, nor shall the total for all such subtenant signs collectively exceed the sign face area al', 'mum building setback, provided that such signs are no more than 4 square feet in sign face area nor more than 6 feet in height.', 'As part of an application for a sign permit, the sign owner must provide the Building Official with a written statement from the installer that the sign', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14148', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:DAVENPORT:GENERAL', 'Davenport city', 'IA', 'CITY_VERIFIED', '100 sq ft', '10 ft', 'Permit required', 'Freestanding signs - residential subdivision are permitted a maximum sign area of 100 square feet per sign and a maximum sign height of 10 feet per sign.', 'Freestanding signs - residential subdivision are permitted a maximum sign area of 100 square feet per sign and a maximum sign height of 10 feet per sign.', 'The following activities are exempt from requiring a sign permit: 1.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14152', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:HUMBOLDT:GENERAL', 'Humboldt city', 'IA', 'CITY_VERIFIED', '16 sq ft', '22 ft', 'Permit required', 'provided, that (i) the total area of such sign is not greater than 16 square feet with no one side greater than eight feet in length, (ii) the vertical dimension of any letter or number is no', 'The maximum height of any off-premises sign shall be 22 feet, as measured from the average ground elevation at the base of the structural support of the sign.', 'dditional Regulations for Non-Residential Districts | 169.03 Definitions | 169.10 Off-Premises Signs | 169.04 Sign Permit Required | 169.11 Maintenance | 169.05 Determination of Sign Size | 169.12 Miscellaneous Regulations | 169.06', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14151', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:LE_MARS:GENERAL', 'Le Mars city', 'IA', 'CITY_VERIFIED', '30 sq ft', '10 ft', 'Permit required', 'ich such signs are located may be maintained subject to the provisions of this section provided such signs do not exceed 30 square feet in area or remain longer than six months.', 'Projecting signs must have a minimum height of 10 feet from grade level to the bottom of the sign.', 'llowed at all other locations and will be considered temporary in nature and with the issuance of a temporary sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14411', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:MANCHESTER:GENERAL', 'Manchester city', 'IA', 'CITY_VERIFIED', '50 sq ft', '20 ft', 'Permit required', 'The total sign surface area of a sign or combination of signs shall not exceed one-half square foot for each lineal foot of a lot frontage but in no case more than 50 square feet in area per zoning lot.', 'Such sign shall be placed so as to be entirely within the property line of the premises upon which the sign is located and the bottom edge of such sign shall be at least eight feet above the level of the ground and the overall height shall ', 'No sign shall be placed or erected within the area regulated by this section without first obtaining a permit therefor.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14154', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:MARSHALLTOWN:GENERAL', 'Marshalltown city', 'IA', 'CITY_VERIFIED', '100 sq ft', '50 ft', 'Permit required', 'The lesser of 100 square feet or the maximum permitted sign area of a monument sign, or pylon sign.', 'Where any advertising sign is directly adjacent to lots with buildings, the setback shall be no less than the building structure, but no sign shall be required to have a setback greater than 50 feet.', 'above grade | Illumination | -- | External | Sign Permit Required | -- | Yes | | Canopy (or Over-Canopy) Sign | | --- | | ![image](image_2.png) | Number Allowed | --', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14157', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:NEWTON:GENERAL', 'Newton city', 'IA', 'CITY_VERIFIED', '3 sq ft', '6 ft', 'Permit required', 'me occupations shall be allowed either 1 free-standing, swinging yard sign, sometimes called a colonial sign, maximum of 3 square feet sign area, maximum 6 feet in height, minimum of 10 feet setback from any property line, or one 3- square-', '1 sign per building no larger than 12 square feet is permitted | Home occupation sign | Home occupations shall be allowed either 1 free-standing, swinging yard sign, sometimes called a colonial sign, maximum of 3 square feet sign area, maxi', 'A copy of the sign program shall be provided at the time any individual lot applies for a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14158', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:OELWEIN:GENERAL', 'Oelwein city', 'IA', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', 'Temporary signs (not more than six months) advertising the sale or lease of the premises not to exceed 32 square feet in area.', 'Two free standing signs per business not to exceed 25 feet in height and 100 square feet per face.', 'Application for off premise sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14155', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:OTTUMWA:GENERAL', 'Ottumwa city', 'IA', 'CITY_VERIFIED', '32 sq ft', '26 ft', 'Permit required', 'Portable signs shall not exceed 32 square feet in area.', 'Freestanding signs are subject to site plan review, approval, and maximum height restriction of 26 feet.', 'A sign permit is obtained for the sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14156', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IA:CITY:PELLA:GENERAL', 'Pella city', 'IA', 'CITY_VERIFIED', '50 sq ft', '50 ft', 'Permit required', '(5) Signs less than 30 feet in height shall be limited to a maximum sign area of 50 square feet.', '(2) A sign area of up to 150 square feet for signs 50 feet in height.', 'The applicant shall submit the sign permit application to the Zoning Administrator, who first will review the proposed sign in relation to the dimension', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14153', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ID:CITY:EMMETT:GENERAL', 'Emmett city', 'ID', 'CITY_VERIFIED', '50 sq ft', '20 ft', 'Permit required', 'not be permitted on any public right-of-way, shall be no higher than nine feet above natural grade, and shall not exceed a maximum sign area of 50 square feet.', 'The maximum height of any freestanding sign shall be 20 feet, except as otherwise regulated under section 9-12-12, sign overlay districts, of this chapter.', 'A sign permit is not needed for a new sign face, or a change in the advertising content appearing on the sign face.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14159', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ID:CITY:NAMPA:GENERAL', 'Nampa city', 'ID', 'CITY_VERIFIED', '90 sq ft', '15 ft', 'Permit required', 'eature electronic reader board message centers: The electronic display/message center portion of a sign shall not exceed 45 percent of the sign''s overall area or 90 square feet whichever is more restrictive, and shall be made an integral pa', 'Structural engineering calculations for any freestanding or monument signs that are over 15 feet in height shall also be required.', 'Application for a sign permit must be filed for relocation of a billboard.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14160', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:BLOOMINGTON:GENERAL', 'Bloomington city', 'IL', 'CITY_VERIFIED', '2 sq ft', '12 ft', 'Permit required', 'No trespassing or no dumping signs not to exceed 1 1/2 square feet in the area per sign and not exceeding four in number per lot, except that special permission may be obtained', 'Directional signs shall not exceed four square feet per face in area nor exceed 12 feet in height.', '3.11] Sign permit appeals.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14174', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:CARROLLTON:GENERAL', 'Carrollton city', 'IL', 'CITY_VERIFIED', '16 sq ft', '12 ft', 'Permit required', 'the sale, rental or lease of the premises on which they are located: such signs on residential property shall not exceed six square feet; on other property, such signs shall not exceed 16 square feet.', '(4) The length or width of any freestanding sign shall not exceed 12 feet.', 'A permit is required for all temporary signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14170', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:CHICAGO:GENERAL', 'Chicago city', 'IL', 'CITY_VERIFIED', '100% of facade', '4 ft', 'Permit required', 'The total sign face area of all flashing signs on a lot may not exceed 25% of overall sign area limit or 100 square feet, whichever is less.', 'Such a temporary freestanding sign: (a) may not exceed 18 inches × 18 inches in area or 4 feet in height in RS1, RS2, or RS3 districts;', '3) and that is located on a ground floor shall be allowed one fast-track business sign without the need for a sign permit issued by the Department of Buildings, subject to the restrictions of this Section 4-4-100.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14165', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:EAST_PEORIA:GENERAL', 'East Peoria city', 'IL', 'CITY_VERIFIED', '100 sq ft', '35 ft', 'Permit required', 'One sign within a planned unit development not to exceed 100 square feet in sign area.', 're for the on-premises sign which will serve as the sign structure for the collocated off-premises sign has a height in excess of 35 feet and has been lawfully erected.', 'The off-premises sign permit shall be granted only after approval by the city council subsequent to receipt of a recommendation from the z', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14412', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:EFFINGHAM:GENERAL', 'Effingham city', 'IL', 'CITY_VERIFIED', '72 sq ft', '26 ft', 'Permit required', '(Such Sign shall not be larger than 72 square feet.) D.', '(2) *Material.* All Freestanding Signs over 72 square feet in area and 26 feet in height shall have structural elements of steel, double pedestal, and double faced construction in compliance with al', 'd within the corporate limits and extraterritorial jurisdiction of the City of Effingham, Illinois, without a Sign Permit issued therefor by the City of Effingham, if it is as follows: (1) If it is a new Sign;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14163', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:EUREKA:GENERAL', 'Eureka city', 'IL', 'CITY_VERIFIED', '12 sq ft', '30 ft', 'Permit required', 'Each such "open house" sign may not exceed 12 square feet in area and no such sign may be illuminated.', '(2) The maximum height above grade of such billboard shall not exceed 30 feet;', 'Sign permit required; exemption..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14168', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:GALENA:GENERAL', 'Galena city', 'IL', 'CITY_VERIFIED', '20 sq ft', '12 ft', 'Permit required', '(4) Message signs shall not exceed 20 square feet in size and shall not exceed ten feet in any direction.', '(b) The free-standing sign shall not exceed 12 feet in height from grade and shall comply with regulations set forth in §§ 154.806(G) and 154.807(B).', 'O-03-45, passed 12-22-03) Penalty, see § 10.99 § 154.803 SIGN PERMIT REQUIRED..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14161', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:GREENVILLE:GENERAL', 'Greenville city', 'IL', 'CITY_VERIFIED', '15 sq ft', '100 ft', 'Permit required', 'eal estate signs advertising the sale or lease of space within commercial or industrial buildings shall be no greater than 15 square feet in area, nor six feet in height, and shall be limited to one sign per street front.', 'ers or planned industrial parks, 2 monument-style free-standing signs not exceeding 50% each of the permitted height and area, and spaced not closer than 100 feet to any other free-standing identification sign, shall be permitted to be allo', 'a sign that does not conform with the requirements of this chapter or for which there is no current and valid sign permit shall be obligated to remove such sign or, in the case of a non-conforming sign, to bring it into conformity', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14172', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:LITCHFIELD:GENERAL', 'Litchfield city', 'IL', 'CITY_VERIFIED', '32 sq ft', '5 ft', 'Permit required', '(B) The sign may not exceed 32 square feet;', '"V" shape with an interior angle between the faces of not more than 90 degrees with the distance between the sign faces not exceeding 5 feet at their closest point.', 'blic interest signs shall be submitted to the Building and Zoning Department for review and the issuance of a sign permit prior to the installation of public interest signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14175', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:MASCOUTAH:GENERAL', 'Mascoutah city', 'IL', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'Such sign shall not exceed 32 square feet of gross sign area per sign face with not more than two sign faces.', '(c) Sites with 150 feet or more of sign frontage shall be allowed one freestanding sign, not to exceed 20 feet in height, or one low monument sign allowed in paragraph (b) above.', 'A permit is required for a residential development identification sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14173', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:MATTOON:GENERAL', 'Mattoon city', 'IL', 'CITY_VERIFIED', '400 sq ft', '25 ft', 'Permit required', 'ay sign shall exceed the following limits (all dimensions include border and trim, but exclude supports): (a) Maximum area: 400 square feet.', 'and shall be used only to identify the name and location of the industrial park; (2) No single identification sign shall be larger than 125 square feet per side nor shall exceed a height of 25 feet.', 'The applicant for a sign permit shall pay a fee to the city through the office of the Community Development Office.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14171', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:MOUNT_VERNON:GENERAL', 'Mount Vernon city', 'IL', 'CITY_VERIFIED', '75 sq ft', '25 ft', 'Permit required', 'ng, illuminated or non-illuminated, with one or two sides permitted having total square footage not exceeding 75 square feet for one side or 150 square feet for two sides, with a maximum height of 25 feet measured from top of the sign and m', '(2) One wall sign, illuminated or non-illuminated, having total square footage not exceeding 75 square feet and having a maximum height of 25 feet measured from top of sign.', '21, § 21-125.2) § 161.227 FEES FOR SIGN PERMIT AND SIGN TRANSFER PERMIT..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14413', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:MOUNT_ZION:GENERAL', 'Mount Zion village', 'IL', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', 'business or organization.* The sign shall be located entirely on the property of the future location and may not exceed 32 square feet in sign area in residential districts, or 64 square feet in commercial or industrial districts.', 'her restrictions herein contained, no freestanding ground sign, canopy sign or projecting sign shall exceed a height of 25 feet above the average terrain or adjacent road level (whichever is greater).', 'Sign permit appeals..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14414', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:NAPERVILLE:GENERAL', 'Naperville city', 'IL', 'CITY_VERIFIED', '1.5 sq ft per linear foot of facade for facades with street frontage or adjacent parking with customer access', '10 feet from grade, may be increased an additional 2 feet for architectural features on monument signs', 'Permit required', 'wall, awning, and canopy signage (in any combination) shall be permitted up to a maximum sign area of one and one-half (1.5) square feet for each linear foot of facade.', 'Ten feet (10), as measured from grade, and may be increased an additional two (2) feet for architectural features for monument signs.', 'Unless exempted from the requirements of this Chapter, no person shall erect or display any sign unless issued a permit.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/il/naperville/codes/code_of_ordinances?nodeId=TIT6ZORE_CH16SI', '14075', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:PINCKNEYVILLE:GENERAL', 'Pinckneyville city', 'IL', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', 'directing the public to such establishment, Such off-premises signs placed in residential districts shall be limited to four square feet and such off-premises signs placed in all other districts shall not exceed 12 square feet in sign area.', '**LOW MONUMENT SIGN.** A freestanding sign not more than 12 feet in height, which is located adjacent to the right-of-way, with individual sign positions available for no more than six', '**APPLICANT.** A person submitting an application for a sign permit who is the owner of the property on which the signs(s) will be located or an agent for the owner who has the', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14169', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:PONTIAC:GENERAL', 'Pontiac city', 'IL', 'CITY_VERIFIED', '120 sq ft', '80 ft', 'Permit required', 'One freestanding sign used for highway identification, not to exceed 120 square feet in surface area, and not to exceed 80 feet in height.', 'One freestanding sign used for highway identification, not to exceed 120 square feet in surface area, and not to exceed 80 feet in height.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14167', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:QUINCY:GENERAL', 'Quincy city', 'IL', 'CITY_VERIFIED', '120 sq ft', '30 ft', 'Permit required', 'No more than six temporary signs may be displayed on a zoning lot and the total sign area shall not exceed 120 square feet.', 'Pole signs shall be allowed as follows: (a) No pole sign shall exceed 30 feet in height.', 'A permit shall be required for signs covered by this provision;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14162', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:SANDWICH:GENERAL', 'Sandwich city', 'IL', 'CITY_VERIFIED', '150 sq ft', '120 ft', 'Permit required', 'ng spaces or automobile service areas, the quantity of wall signs and the allowable aggregate sign area shall not exceed 150 square feet with a maximum of six wall signs and additional aggregate ten square feet and one sign for each ten est', '(5) For businesses with more than 50 off-street parking spaces or automobile service areas, one freestanding sign for each 16 such parking spaces or fraction thereof or automobile service areas, but not to exceed six freestanding signs in t', 'If the deficiency in the sign is not corrected within 30 days, the zoning officer may revoke the sign permit, thus placing the sign owner in violation of this article and liable for a fine as specified in section 98-20', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14166', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IL:CITY:SPRINGFIELD:GENERAL', 'Springfield city', 'IL', 'CITY_VERIFIED', '300 sq ft', '20 ft', 'Permit required', 'A type of freestanding sign that has greater than 300 square feet of sign areas determined by this chapter.', '(c) All ground signs over 20 feet in height, or with a face area greater than 50 square feet, shall be designed by either a structural engineer, or by an', 'SIGN PERMIT.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14164', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:ANDERSON:GENERAL', 'Anderson city', 'IN', 'CITY_VERIFIED', '64 sq ft', '35 ft', 'Permit required', '32-21-13, any number of signs shall be allowed up to a maximum total combined sign area allowance of 64 square feet.', 'In the B-1 and B-2 zones, a freestanding sign may be up to 35 feet in height if it fits the definition of a shopping center sign.', '(n) Following issuance of a sign permit, building permits (and other permits as needed) and completion of installation, the structural engineer shall', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14179', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:AUSTIN:GENERAL', 'Austin city', 'IN', 'CITY_VERIFIED', '100 sq ft', '45 ft', 'Permit required', 'Any movable part of the sign shall have an area not to exceed 100 square feet for a vertical sign, or 50 square feet for a horizontal sign.', 'Notwithstanding the provisions of the chapter, no sign shall at any point be over 45 feet in height above grade level unless the sign is located on a building which has a maximum permitted building height greater than 45 feet.', 'That an approved sign permit was obtained for said existing sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14183', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:BEDFORD:GENERAL', 'Bedford city', 'IN', 'CITY_VERIFIED', '48 sq ft', '35 ft', 'Permit required', 'Residential developments consisting of greater than four acres but less than 40 acres in area may have a sign or signs which have a total combined sign surface area of no more than 48 square feet.', 'No sign shall exceed 35 feet in height, measured from the crown of the road directly in front of the sign.', 're feet, except as specified herein, shall hereafter be erected in a non-residential Zoning District unless a sign permit has been issued by the Building Commissioner.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14177', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:CRAWFORDSVILLE:GENERAL', 'Crawfordsville city', 'IN', 'CITY_VERIFIED', '100 sq ft', '35 ft', 'Permit required', 'Monument signs shall not be higher than eight feet in height, and the maximum surface area of such sign shall not exceed 100 square feet, per side.', 'Pole or pylon signs shall not exceed the building height, or 35 feet in height, whichever is less.', 'Exempt signs shall only be exempt from the sign permit process.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14189', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:DECATUR:GENERAL', 'Decatur city', 'IN', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'One pole sign per lot not to exceed 300 square feet.', 'Such signs shall not exceed 30 feet in height from the surrounding grade to the highest point on the sign.', '**ILLEGAL SIGNS.** A sign which contravenes this section, or a nonconforming sign for which a permit is required under a previous ordinance was not obtained.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14180', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:EVANSVILLE:GENERAL', 'Evansville city', 'IN', 'CITY_VERIFIED', '100 sq ft', '100 ft', 'Permit required', 'Signs shall not be installed for more than 60 days and shall not exceed 100 square feet.', 'No roof sign shall exceed 100 feet in height above the mean level of the roof.', '(A) No permit shall be required for any sign placed flat against the wall of a building advertising the premises to be for sale, rent, or lea', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14181', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:FRANKFORT:GENERAL', 'Frankfort city', 'IN', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', 'Off-premise signs shall meet the following requirements: (1) Such signs shall not exceed 32 square feet in sign area for a sign mounted flat on a building, 32 square feet for a monument sign, and 120 square feet f', '(2) Monument signs shall not exceed six feet in height, and freestanding signs shall not exceed 25 feet.', 'No sign, except as specified herein, shall be erected unless a sign permit has been issued by the Building Inspector.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14178', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:HUNTINGTON:GENERAL', 'Huntington city', 'IN', 'CITY_VERIFIED', '36 sq ft', '6 ft', 'Permit required', 'Maximum sign area: 36 square feet; 3.', '(1) Sign classification: ground sign: (a) Animation: static; (b) Maximum sign area: 32 square feet; (c) Maximum sign height: 6 feet;', '19-C-99, passed 2-8-00) (A) Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14191', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:KNOX:GENERAL', 'Knox city', 'IN', 'CITY_VERIFIED', '150 sq ft', '12 ft', 'Permit required', 'the sign shall not exceed 150 square feet in area nor display more than the name and location of the shopping center;', 'A sign affixed to a building shall not project higher than four feet above building height, and a sign projecting more than 15 inches from a building wall shall have its lowest level not less than 12 feet above the grade below it.', 'ide of the building or exterior wall surface of an existing or proposed building or structure, shall obtain a sign permit from the zoning administrator.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14184', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:LAWRENCEBURG:GENERAL', 'Lawrenceburg city', 'IN', 'CITY_VERIFIED', '200 sq ft', '15 ft', 'Permit required', '(7) The signs may be no larger than 200 square feet in total sign area, have a sign face height of no more than ten feet, and a total sign height not exceeding 1', '(7) The signs may be no larger than 200 square feet in total sign area, have a sign face height of no more than ten feet, and a total sign height not exceeding 15 feet or 15 feet above road grade.', 'Proof of recording of the subdivision plat is required at time of sign permit application.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14187', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:LEBANON:GENERAL', 'Lebanon city', 'IN', 'CITY_VERIFIED', '32 sq ft', '40 ft', 'Permit required', 'Wall, awning or ground signs shall be permitted on the lot of the sales facility and limited to an aggregate square footage not exceeding 32 square feet of sign area.', 'Off-premise signs shall not exceed 40 feet in height and 300 square feet in sign area.', '(1) Sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14185', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:MARION:GENERAL', 'Marion city', 'IN', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'll not be permitted on-premise earlier than 30 days prior to a particular primary or general election, with a maximum sign face not to exceed 32 square feet and six feet in height to the top of the sign.', '(G) An off-premises advertising sign structure on all non-interstate roads within Marion city limits shall have a maximum height not to exceed 30 feet above the existing grade level of the roadway, to the top of the sign face, as measured f', '(M) After notice and public hearing, any sign permit granted in accordance with the provisions of this section may be revoked upon a finding by the Board of Zonin', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14190', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:MARTINSVILLE:GENERAL', 'Martinsville city', 'IN', 'CITY_VERIFIED', '64 sq ft', '32 ft', 'Permit required', 'peration or advertising farm products for sale on the farm are exempt; provided, the total area of sign(s) do not exceed 64 square feet.', 'Maximum height of freestanding signs is 32 feet.', '(8) An improvement location permit shall be required for the erection of an advertising structure.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14186', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:MOUNT_VERNON:GENERAL', 'Mount Vernon city', 'IN', 'CITY_VERIFIED', '200% of facade', '50 ft', 'Permit required', 'of three square feet per each lineal foot of the building wall to which the sign or signs are affixed, shall not exceed 20% of the facade area, and shall not exceed an aggregate display surface area of 200 square feet.', '(6) Outdoor advertising signs shall not exceed 35 feet in height in the B-2/CG District and 50 feet in height in the B-3/CH and M Districts.', '(5) Sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14416', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:NEW_CASTLE:GENERAL', 'New Castle city', 'IN', 'CITY_VERIFIED', '900 sq ft', '50 ft', 'Permit required', 'if two freestanding identification signs are utilized, the combined area (in square feet) of both signs shall not exceed that allowed, based upon the linear street frontage to which the sign is oriented or 900 square feet, whichever is the ', 'The sign shall not exceed 300 square feet in area and 50 feet in height.', 'A sign permit shall be required before the erection, construction, placing or locating of all signs regulated by this chapt', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14415', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:PORTAGE:GENERAL', 'Portage city', 'IN', 'CITY_VERIFIED', '60 sq ft', '48 ft', 'Permit required', 'The maximum area per tenant on such a sign shall be 60 square feet.', 'The maximum dimensions of any billboard sign face shall be 48 feet wide by 14 feet in height, though the billboard sign face area may be increased an additional 20 percent for any signage that is irregu', 'ful for any person to erect, install, construct, enlarge, move, or convert any sign without first obtaining a sign permit from the director of community development.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14182', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:RISING_SUN:GENERAL', 'Rising Sun city', 'IN', 'CITY_VERIFIED', '60 sq ft', '10 ft', 'Permit required', 'one wall sign based on one and one-half square feet of sign area per lineal foot of contiguous exterior wall not to exceed 60 sq. ft., or one projecting sign as specified in division (K) above.', '(c) A free-standing sign not over 5 feet in height, having a maximum total overall dimensional sign area of 30 square feet per side and 60 square feet overall and located not closer than 10 feet to any street right-of-way line.', 'type of fuel sold in an approved automobile service station shall be permitted on the gasoline pumps, and no sign permit shall be required for these signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14417', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:VERSAILLES:GENERAL', 'Versailles town', 'IN', 'CITY_VERIFIED', '32 sq ft', '32 ft', 'Permit required', 'The sign shall not exceed 32 square feet per sign.', 'Each detached sign will be no larger than 32 feet in area and not more than four feet in height.', '(d) Before an application for a sign permit is granted, a permit fee shall be paid to the town in the amount set forth by section 24-4.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14188', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:IN:CITY:WASHINGTON:GENERAL', 'Washington city', 'IN', 'CITY_VERIFIED', '150 sq ft', '6 ft', 'Permit required', 'The size of a business sign shall not exceed 150 square feet.', 'No part of any sign attached to the exterior wall of a building shall be erected to a height in excess of 6 feet above the roof line or parapet line of a building.', 'A sign permit must be obtained from the Building Commissioner.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14176', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KS:CITY:GOODLAND:GENERAL', 'Goodland city', 'KS', 'CITY_VERIFIED', '64 sq ft', '6 ft', 'Permit required', 'Projecting - One square foot for each lineal feet of the building wall from which the sign projects, not to exceed 64 square feet.', '(2)[(3)] Monument Sign: Any sign whose base is greater in width than the face of the sign, and whose height is no greater than 6 feet.', 'amended to read as follows: (1) Section 304 is amended as follows: Any person, firm or corporation desiring a sign permit which is required under the provisions of this article, shall at the time of receiving such permit pay to the', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14194', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KS:CITY:LEAVENWORTH:GENERAL', 'Leavenworth city', 'KS', 'CITY_VERIFIED', '40 sq ft', '15 ft', 'Permit required', 'Undeveloped land over five acres in size shall be allowed two "For Sale" signs not to exceed 40 square feet in area per sign face, with two sign faces permitted.', 'Free-standing signs shall not exceed 15 feet in height.', 'A new sign permit shall not be required unless, (a) the existing sign base, pole, or face is nonconforming to these regulations', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14193', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KS:CITY:TOPEKA:GENERAL', 'Topeka city', 'KS', 'CITY_VERIFIED', '160 sq ft', '25 ft', 'Permit required', '(iii) C-2, U-1: height of sign not to exceed 20 feet; area of sign not to exceed 160 square feet.', '(2) The property owner of the property where the sign will be located provides written consent to the Planning and Development Director; (3) The sign does not exceed 10 square feet and four feet in height; (4) The sign is located no closer ', 'All other freestanding incidental signs shall require a sign permit if permanently affixed to the ground.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14192', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:BARDSTOWN:GENERAL', 'Bardstown city', 'KY', 'CITY_VERIFIED', '30 sq ft', '25 ft', 'Permit required', 'For freestanding signs with a maximum height of 20 feet, the maximum sign area shall not exceed 30 square feet.', '(1) Subdivision identification signs identifying the name subdivision or development name, provided: (a) One sign per each side of a subdivision entrance shall be permitted; (b) Such signs shall be indirectly illuminated; (c) Such signs sha', 'e following signs shall not be erected, placed, established, painted, installed, or created until an approved sign permit has been issued by the Sign Administrator and shall comply with the general sign regulations set forth in thi', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14196', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:DAYTON:GENERAL', 'Dayton city', 'KY', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'Maximum size of individual sign - 300 square feet.', 'Maximum height above grade at top of sign - 30 feet.', 'The following signs may be permitted in any zone without a fee, but will require an application for a sign permit, as provided in § 14.4.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14195', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:MAYFIELD:GENERAL', 'Mayfield city', 'KY', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', 'Illuminated signs may be constructed of fire-resistant wood if they are no larger than 12 square feet in area.', 'y be issued a permit under this chapter for a sign suspended over a right-of-way or a free standing sign over 20 feet in height, such person shall obtain and file with the city sign permit department;', 'right-of-way or a free standing sign over 20 feet in height, such person shall obtain and file with the city sign permit department;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14198', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:PIKEVILLE:GENERAL', 'Pikeville city', 'KY', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', '(b) Shall be allowed a maximum sign area of 300 square feet;', '(b) Shall be allowed a maximum sign area of 300 square feet; (c) Shall not exceed a height of 30 feet high shall be measured from the nearest road grade elevation;', 'oundaries of the city, on private or public property, or cause the same to be done, without first obtaining a sign permit for each sign from the Codes and Zoning Enforcement Officer.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14199', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:RICHMOND:GENERAL', 'Richmond city', 'KY', 'CITY_VERIFIED', '12 sq ft', '15 ft', 'Permit required', 'Real estate signs located on a single residential lot shall be limited to one sign, not greater than six feet in height and 12 square feet in area.', 'al estate signs advertising the sale or lease of vacant commercial or industrial land shall be limited to one sign per street front, and each sign shall be not greater than 15 feet in height, and 50 square feet for property of ten acres (40', 'Portable signs shall not be displayed prior to obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14200', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:SCOTTSVILLE:GENERAL', 'Scottsville city', 'KY', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', 'Signs shall not exceed 32 square feet in area each.', '(a) Freestanding signs shall not exceed 75 square feet in area, 25 feet in height, and shall have a minimum setback of ten feet.', 'are exempt from the provisions of this subchapter and are, therefore, exempt from the requirement to obtain a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14201', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:KY:CITY:SPRINGFIELD:GENERAL', 'Springfield city', 'KY', 'CITY_VERIFIED', '250 sq ft', '20 ft', 'Permit required', 'Individual signs shall not exceed 250 square feet in area; 3.', 'Sign shall not exceed 32 square feet in area, eight feet in height and shall have a minimum setback of 20 feet from any street.', 'are exempt from the provisions of this subchapter and are, therefore, exempt from the requirement to obtain a sign permit: (A) Signs not visible beyond the boundaries of the property upon which they are located;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14197', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:LA:CITY:NATCHITOCHES:GENERAL', 'Natchitoches city', 'LA', 'CITY_VERIFIED', '72 sq ft', '45 ft', 'Permit required', 'anent detached signs for the purpose of identification of a residential or townhouse subdivision/development, limited to one sign per subdivision/development entrance and not exceeding 7 feet in height and 72 square feet in size per sign fa', '; detached signs not exceeding 45 feet in height in B-3 districts and detached signs not exceeding 60 feet in height in I-A, I-1 and I-2 districts if such signs are located more than 300 feet from residentially zoned properties; otherwise, ', '(3) A sign permit shall be required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14202', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:LA:CITY:NEW_ROADS:GENERAL', 'New Roads city', 'LA', 'CITY_VERIFIED', '300 sq ft', '15 ft', 'Permit required', '(b) The maximum area (each face) of any off-premises sign within the City of New Roads shall be 300 square feet and shall have a maximum height of 45 feet.', '(2) Height in these districts shall be limited to 15 feet, measured from ground level at the sign base.', 'A city approved sign permit must first be obtained before any signage construction can take place.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14418', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:LA:CITY:PLAQUEMINE:GENERAL', 'Plaquemine city', 'LA', 'CITY_VERIFIED', '32 sq ft', '12 ft', 'Permit required', '(a) The maximum area of the face of any one off-premises sign shall be 32 square feet with a maximum height of 12 feet from ground level.', '(a) The maximum area of the face of any one off-premises sign shall be 32 square feet with a maximum height of 12 feet from ground level.', 'In the event the city rejects the application for the sign permit, the basis for the rejection shall be submitted in writing to the applicant.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14203', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:LA:CITY:SHREVEPORT:GENERAL', 'Shreveport city', 'LA', 'CITY_VERIFIED', '1 sq ft per linear foot of building wall where mounted, or 40 sq ft, whichever is greater; frontages cannot be combined', 'Monument 8 ft in C-1 through C-4; pole 40 ft in C-3 and C-4. Increased to 25 ft where development has 200 ft frontage an', 'Permit required', 'The maximum size of a wall sign is established at one square foot per linear foot of building wall where the wall sign will be mounted or 40 square feet, whichever is greater.', 'C-3 | 64 sf | 8'' | 80 sf | 40''', 'Signs that require a sign permit are delineated in this Article and are required to obtain a sign permit in accordance with Article 16 .', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/la/shreveport/codes/unified_development_code?nodeId=ART9SIRE', '14076', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MA:CITY:FITCHBURG:GENERAL', 'Fitchburg city', 'MA', 'CITY_VERIFIED', '100 sq ft', '24 ft', 'Permit required', 'Freestanding signs shall not exceed 100 square feet in area.', 'The top of any freestanding sign shall not exceed 24 feet, nor for any sign within 200 feet of the center lines of intersecting streets shall the bottom be less than 8', 'All signs erected under a sign permit and all signs erected without a sign permit and in existence at the passage of this article shall be made to', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14204', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MA:CITY:GREENFIELD:GENERAL', 'Greenfield city', 'MA', 'CITY_VERIFIED', '80% of facade', '10 ft', 'Permit required', 'The total combined area of such signs shall not exceed 10% of the area of the building face upon which the signs are attached or a maximum of 80 square feet whichever is less.', '(c) One freestanding sign identifying the establishments on the premises not to exceed 25 square feet in total area and 10 feet in height.', 'All signs, unless otherwise specified in this chapter, require a sign permit from the Inspector of Buildings who shall determine conformance of a sign allowed by right according to the p', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14206', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MA:CITY:QUINCY:GENERAL', 'Quincy city', 'MA', 'CITY_VERIFIED', '50 sq ft', '20 ft', 'Permit required', 'Wall signs may be a maximum of 50 square feet.', 'One ground sign visible to the road or motorist and pedestrian at the entryway which provides direct access to the property shall be permitted, provided that it is no larger than 50 square feet and no more than 20 feet in total height.', 'If the owners or landlords of such signs are able to produce a valid sign permit issued by the --- ²⁶ Editor’s Note: Throughout this chapter, references to the "Historic District Commission"', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14205', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MD:CITY:CHESAPEAKE_BEACH:GENERAL', 'Chesapeake Beach town', 'MD', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', '(g) Temporary contractors'', architects'' or building signs, provided that the area of any such sign shall not exceed 12 square feet.', 'The maximum height for freestanding signs shall be 20 feet.', 'No permit shall be required for the repainting or repapering of a sign which conforms to the provisions of this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14419', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MD:CITY:PORT_DEPOSIT:GENERAL', 'Port Deposit town', 'MD', 'CITY_VERIFIED', '100 sq ft', '40 ft', 'Permit required', 'The allowable total sign area of this sign shall not exceed a maximum size of 100 square feet.', 'No person shall erect any ground sign the total height of which is greater than 40 feet above the level of the street upon which the sign faces, or above the adjoining ground level if such ground l', 'Sign Permit Required ....................................................................................................', 'MUNICIPAL_CONDITIONAL', 'https://www.portdeposit.org/ordinances', '14049', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MD:CITY:WESTMINSTER:GENERAL', 'Westminster city', 'MD', 'CITY_VERIFIED', '150 sq ft', '20 ft', 'Permit required', 'lding contractors'' and professional persons'' temporary signs on buildings or subdivisions under construction, limited to a total area for all such signs on said buildings or subdivisions of 150 square feet during the period of construction.', 'Applications for signs which do not exceed 64 square feet in total area and which do not exceed 20 feet in height shall be approved by the Zoning Administrator.', 'Except as provided in § 164-120, no sign shall be erected, altered or relocated without a sign permit issued by the Zoning Administrator.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14207', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ME:CITY:BELFAST:GENERAL', 'Belfast city', 'ME', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'subject to the following requirements: the sign is located outside of the public right-of-way, the sign is no greater than 32 square feet in size, the sign is not displayed more than seven days prior to the start of construction and is remo', 'Maximum height shall not exceed height of roof ridge, except in the zoning districts identified in Article VI, 98 86-154, where a sign may not exceed 10 feet above roof ridge.', 'l erect, modify or move any sign without first applying for and obtaining from the Code Enforcement Officer a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14208', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ME:CITY:WESTBROOK:GENERAL', 'Westbrook city', 'ME', 'CITY_VERIFIED', '60 sq ft', '16 ft', 'Permit required', '(b) The total area of the changeable message sign shall not exceed 60 square feet per side.', 'Any exterior linear dimension of a freestanding sign may not exceed 16 feet.', 'on (sandwich board sign only) or that shall extend into (blade and/or awning only) the public right-of-way a permit is required on an annual basis and shall be accompanied by proof of general liability insurance coverage in the amount of', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14209', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:ALBION:GENERAL', 'Albion city', 'MI', 'CITY_VERIFIED', '32 sq ft', '40 ft', 'Permit required', 'Real estate signs shall be no larger than nine square feet in residential zone districts and no larger than 32 square feet in non-residential zone districts.', '(5) Sign height shall not exceed 40 feet.', '*Exempted sign*: A sign which is not required to obtain a sign permit, but must comply with all other provisions of this article.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14215', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:ALMA:GENERAL', 'Alma city', 'MI', 'CITY_VERIFIED', '16 sq ft', '14 ft', 'Permit required', 'Placed within a permitted parking lot, such signs are a maximum of six feet in height and do not exceed 16 square feet in area.', 'Also, the sign shall not be installed above a maximum mounting height of 14 feet and in no event above the highest area surface of the wall upon which the sign is attached.', 'The following signs are specifically exempt for the sign permit requirements but are subject to the following regulations and standards: (1) Owner/tenant signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14214', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:CHEBOYGAN:GENERAL', 'Cheboygan city', 'MI', 'CITY_VERIFIED', '50 sq ft', '15 ft', 'Permit required', 'All sides of the sign shall not exceed 50 square feet in area, except by special permission of the Zoning Board of Appeals.', 'No wall sign shall extend more than 24 inches beyond the building and shall be attached to a wall at a height of not less than seven feet above the grade line or not less than 15 feet, six inches, above the grade line of any alley, and shal', '(H) **Permit fees.** A permit shall be required for every sign structure regulated by this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14211', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:CLARE:GENERAL', 'Clare city', 'MI', 'CITY_VERIFIED', '2 sq ft', '20 ft', 'Permit required', 'pe | Maximum Area of Any Individual Sign | Maximum Height (Freestanding) | (1) Residential | Freestanding | 0.2 square feet (sf) of sign area per linear foot of street frontage, provided the maximum allowable total area shall not be less th', 'Pylon signs shall not exceed a maximum height of 30 ft in the area designated as "Regional Commercial" on the city''s Future Land Use Map and a maximum height of 20 ft in the area designated as "Neighborhood Commercial" on the city''s Future ', 'hat no such sign shall be erected or altered until approved by the building official/city manager and until a sign permit has been issued pursuant to this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14210', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:DETROIT:GENERAL', 'Detroit city', 'MI', 'CITY_VERIFIED', '700 sq ft', '200 ft', 'Permit required', '(3) **Area.** The area of any local advertising sign must not exceed 80 percent of the area of the façade to which the sign is affixed, but in no case greater than 700 square feet if the sign is constructed as a wall sign, or 875 square fee', 'ed by its clearance and the linear width of the building façade to which the sign is affixed, measured at the height of the sign, as follows: (i) For any sign with a clearance of at least 100 feet but less than 200 feet, the area of the sig', '(a) An application for the erection or alteration of any sign on a premises for which a permit is required by Section 4-4-17 of this Code shall be made on a form that is provided by the Department.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14212', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:IRON_RIVER:GENERAL', 'Iron River city', 'MI', 'CITY_VERIFIED', '20 sq ft', '100 ft', 'Permit required', 'urant shall be permitted in addition to other signs permitted under these regulations provided such sign does not exceed 20 square feet in area.', 'The second sign shall not exceed 50 percent of the area requirements set forth herein and is to be placed at least 100 feet from the first sign and along the other street.', 'inistrator may allow a business, to use a temporary sign for up to a 30-day period four times per year with a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14420', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:KALAMAZOO:GENERAL', 'Kalamazoo city', 'MI', 'CITY_VERIFIED', '150 sq ft', '200 ft', 'Permit required', 'Maximum sign area: 150 square feet;', 'mum luminescence of the sign shall not exceed 0.2 footcandle over ambient light conditions when measured at a height of five feet facing the sign face at a distance of 200 feet.', 'A permit is required as follows: (1) Sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14213', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:LANSING:GENERAL', 'Lansing city', 'MI', 'CITY_VERIFIED', '15 percent of building facade area; max 50 sq ft (frontage up to 39 ft), 150 sq ft (40-99 ft), 200 sq ft (100+ ft). Faca', '25 feet (S-C, MX-C, MX-1, MX-2, DT-2, IND, INST districts); 6 ft if set back less than 10 ft', 'Permit required', 'Up to 39 lineal feet of building frontage | 15 percent of building facade area Maximum size of 50 square feet 40 feet to 99 feet of lineal building frontage | 15 percent of building facade area Maximum size 150 square feet 100 feet or more of lineal building frontage | 15 percent', 'Sign shall not exceed 25 feet in height and 120 square feet in area.', 'Unless specifically exempt under this chapter, no person shall erect, construct, relocate, or cause to be erected, constructed, relocated, or significantly altered, any sign, without first obtaining a sign permit with information required by the Building Safety Office.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/mi/lansing/codes/code_of_ordinances?nodeId=COOR_PT13MIBURE_TIT2SIOR', '14077', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:ROSS:GENERAL', 'Ross', 'MI', 'CITY_VERIFIED', '12 sq ft', '6 ft', 'Permit required', 'Temporary signs shall not exceed 12 square feet in total area or 4 feet in height per sign, and may not be placed in a prohibited sign area.', 'Temporary signs shall not exceed 32 square feet in total area or 6 feet in height per sign, and may not be placed in a prohibited sign area.', 'Sign Permit Required.', 'MUNICIPAL_CONDITIONAL', 'https://rosstownshipmi.gov/ordinances/', '14052', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MI:CITY:WEST_BRANCH:GENERAL', 'West Branch city', 'MI', 'CITY_VERIFIED', '16 sq ft', '25 ft', 'Permit required', '(3) Small off-premises signs shall be no greater than 16 square feet.', 'The entire cluster signs shall not exceed 25 feet in height.', 'A sign permit shall become null and void if the work for which the permit was issued has not been completed within a period', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14421', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:BEMIDJI:GENERAL', 'Bemidji city', 'MN', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'residential uses, including churches, schools, clinics, are allowed one freestanding sign per street frontage not to exceed 32 square feet in sign area.', '(1) No sign shall exceed 30 feet in height.', 'similar peril to the extent of 50 percent or more of its estimated market value at the time of damage and no sign permit have been applied for within 180 days of the date of destruction.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14217', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:BUFFALO:GENERAL', 'Buffalo city', 'MN', 'CITY_VERIFIED', '32 sq ft', '100 ft', 'Permit required', '(12) *Portable sign illumination and use restriction; permit required.* Portable signs may not exceed 32 square feet and may not be illuminated with any flashing device.', 'Each such sign shall not exceed 32 square feet in area, shall be located at least 100 feet from any preexisting home, and shall be removed within one year from the date of building permit issuance or', 'The following information for a sign permit shall be supplied by an applicant if requested by the city: (1) Name, address and telephone number of person', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14220', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:CALLAWAY:GENERAL', 'Callaway city', 'MN', 'CITY_VERIFIED', '150 sq ft', '15 ft', 'Permit required', '(7) Any freestanding business sign face shall not exceed 15 feet in total length, nor ten feet in height, nor 150 square feet in total area.', '(7) Any freestanding business sign face shall not exceed 15 feet in total length, nor ten feet in height, nor 150 square feet in total area.', '(2) A sign permit is issued;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14221', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:CARVER:GENERAL', 'Carver city', 'MN', 'CITY_VERIFIED', '30 sq ft', '20 ft', 'Permit required', 'The sign shall not exceed 30 square feet in area and ten feet in height.', 'The dimensions of the sign shall not exceed 480 square feet in area and the maximum height 20 feet in height.', 'Applications for sign permits shall be filed by the sign owner or its agent via the city''s sign permit application or building permit application.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14225', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:DEER_RIVER:GENERAL', 'Deer River city', 'MN', 'CITY_VERIFIED', '35 sq ft', '15 ft', 'Permit required', 'New signs not to exceed 35 square feet in aggregate sign area may be erected only upon the complete removal of all other signs existing at the time', '(c) *Multi-tenant monument signs.* One monument sign shall be permitted for each multi-tenant building provided the surface area of the sign does not exceed 100 square feet per side, 15 feet in height, and is setback in no case less than 20', 'The issuing authority shall approve or deny the sign permit in an expedited manner no more than 60 days from the receipt of the complete application, including applicabl', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14424', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:DILWORTH:GENERAL', 'Dilworth city', 'MN', 'CITY_VERIFIED', '60 sq ft', '8 ft', 'Permit required', 'ng special events or fundraisers held within the city for non-profit organizations are permitted for a period not to exceed 30 days prior to an event; (4) That no portable sign may exceed 60 square feet in area or 8 feet in height;', 'tities must wait 60 days following the removal of a portable sign before erecting another on-premise portable sign; (3) Portable signs advertising special events or fundraisers held within the city for non-profit organizations are permitted', '(3) A sign permit must be obtained prior to installation of any commercial signs, with the exception of signs mounted flat agai', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14222', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:GAYLORD:GENERAL', 'Gaylord city', 'MN', 'CITY_VERIFIED', '150 sq ft', '12 ft', 'Permit required', 'The sign area of any such pylon sign shall not exceed 150 square feet, except when adjacent to a principal arterial.', 'Such sign shall not exceed 48 square feet in area and shall not exceed 12 feet in width or six feet in height.', 'After the effective date of this chapter, no sign permit shall be issued, nor shall any sign, except as hereinafter specified, be erected, substantially improved, con', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14223', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:HUTCHINSON:GENERAL', 'Hutchinson city', 'MN', 'CITY_VERIFIED', '48 sq ft', '27 ft', 'Permit required', 'provided, the signs do not exceed 48 square feet in aggregate surface area per sign side, identify only the plat in which they are located, are non-illuminate', 'Freestanding signs shall not exceed 27 feet in height and must be set back at least five feet from any property line.', '(c) Obtaining banner sign permit applications 1.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14227', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:JACKSON:GENERAL', 'Jackson city', 'MN', 'CITY_VERIFIED', '35 sq ft', '35 ft', 'Permit required', 'New signs not to exceed 35 square feet in aggregate sign area may be erected on a nonconforming building.', 'The structures may not exceed 35 feet in length, 12 feet in height of sign facing, and 40 feet in total height.', '(B) No sign shall project horizontally more than 24 inches over a public sidewalk, except that the Council may, after a report from the Planning Commission, grant an interim use permit for a period not to exceed 1 year to allow advertising ', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14218', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:LE_SUEUR:GENERAL', 'Le Sueur city', 'MN', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', '(7) One sign not to exceed 32 square feet in area may be placed along the public right-of-way adjoining a development of five lots or residential units', 'and (b) No such sign shall exceed 25 feet in height, measured from the natural grade on which it is located;', 'dwelling group of three or more units, and the sign shall not exceed six square feet in area per surface and no sign shall be so constructed as to have more than two surfaces; and (c) One nameplate sign for each permitted principal use or u', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14427', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:LUVERNE:GENERAL', 'Luverne city', 'MN', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', '(2) Real estate signs advertising the sale of lots located within a subdivision shall be limited to one sign per entrance to the subdivision, and each sign shall be no greater than 12 square feet in area, nor eight feet in height.', 'al estate signs advertising the sale or lease of vacant commercial or industrial land shall be limited to one sign per street front, and each sign shall be no greater than 96 square feet and 12 feet in height.', '(4) No portable sign shall be displayed prior to obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14216', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:MADISON:GENERAL', 'Madison city', 'MN', 'CITY_VERIFIED', '9 sq ft', '16 ft', 'Permit required', 'ermitted designating the conditions of use and name of business served by the parking, provided the sign does not exceed 9 square feet.', 'The sign shall be not greater than 32 square feet in area and located not closer than 16 feet to any other zoning lot.', 'A zoning permit is required for erection, construction, placement, or replacement of any sign to be permanently attached to a building or', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14219', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:MANKATO:GENERAL', 'Mankato city', 'MN', 'CITY_VERIFIED', '32 sq ft', '15 ft', 'Permit required', 'The total area of such signs shall not exceed 32 square feet.', 'Signs abutting an elevated highway may exceed the maximum height requirement, provided that the top of the sign shall not exceed 15 feet above the grade elevation of such elevated four lane highway directly adjacent to such property on whic', '(a) No sign shall be erected, re-erected, or altered unless a permit has been obtained, unless no permit is required pursuant to section 10-1697.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14226', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:PARK_RAPIDS:GENERAL', 'Park Rapids city', 'MN', 'CITY_VERIFIED', '32% of facade', '8 ft', 'Permit required', 'Such signs shall not exceed 50% of the window area or 32 square feet, which ever is more restrictive.', '(b) Monument signs greater than 8 feet in height shall be constructed with the entire bottom of the sign structure in contact with the ground.', '(4) A temporary sign permit is required for portable signs which are allowed for 4 times per year, each for a 3-week time period.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14422', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:SOUTH_ST_PAUL:GENERAL', 'South St. Paul city', 'MN', 'CITY_VERIFIED', '700 sq ft', '12 ft', 'Permit required', '(2) The maximum allowable size shall be 700 square feet per sign surface and no sign shall contain more than two sign surfaces.', 'district except that monument signs for multi-tenant commercial-retail structures may be allowed to be up to 12 feet in height.', 'A conditional use permit shall be required for any dynamic display off-premises sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14423', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:ST_JAMES:GENERAL', 'St. James city', 'MN', 'CITY_VERIFIED', '700 sq ft', '45 ft', 'Permit required', 'The total area of any off-premises sign shall not exceed 700 square feet, computed on the basis of one side of any double-faced sign.', 'The sign, and its supporting structure, shall not exceed 45 feet in height.', 'The following temporary signs are permitted without a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14425', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:ST_PETER:GENERAL', 'St. Peter city', 'MN', 'CITY_VERIFIED', '75 sq ft', '35 ft', 'Permit required', 'A pole sign shall not exceed 75 square feet on any one side and no more than two sides of said sign shall be used for advertising purposes.', 'A pole sign shall not exceed 35 feet in height above grade.', 'Prior to issuance of a sign permit for a new sign or the replacement of an existing sign, the applicant shall complete a design review applicati', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14426', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MN:CITY:WORTHINGTON:GENERAL', 'Worthington city', 'MN', 'CITY_VERIFIED', '32 sq ft', '5 ft', 'Permit required', 'During non-state general election years, political signs shall not exceed eight square feet in area in residential districts and 32 square feet in all other districts.', 'Freestanding signs placed outside of the required front yard setback area shall not exceed 8.5 feet in height except for § 153.21 (Scoreboards).', 'cted in accordance with applicable building codes, and a building permit shall be obtained in addition to the sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14224', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:BOONVILLE:GENERAL', 'Boonville city', 'MO', 'CITY_VERIFIED', '800 sq ft', '60 ft', 'Permit required', 'ding designated business routes, provided that such detached signs shall be a minimum height of 60 feet and a maximum size of 800 square feet, provided that no point on such signs shall be farther than 1,320 feet back from the right-of-way ', 'Height = 1 × setback distance with a maximum height of 60 feet being allowed height being measured from the ground to the top of the sign.', 'Application for sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14235', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:BRANSON:GENERAL', 'Branson city', 'MO', 'CITY_VERIFIED', '32 sq ft', '13 ft', 'Permit required', 'Banner signs shall not exceed 32 square feet of sign area, per side.', 'ZONING (ii) A clear, unobstructed area, a minimum of 13 feet in height above existing finish grade level when a pole sign is located over a vehicle access or parking area.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14234', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:BUTLER:GENERAL', 'Butler city', 'MO', 'CITY_VERIFIED', '60 sq ft', '15 ft', 'Permit required', 'Such signs shall not exceed 60 square feet in area, unless made of incombustible materials.', 'Display signs shall not exceed 15 feet in height above the ground on which they rest, except that along the highway, freestanding identification pole signs fo', 'blic sidewalks adjacent to buildings with zero-foot setbacks within the commercial zoning districts without a sign permit, when in compliance with the following: (1) The sign face and frame shall be no more than three feet wide or', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14232', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:CAPE_GIRARDEAU:GENERAL', 'Cape Girardeau city', 'MO', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', '(8) The maximum area of a billboard sign face shall be 300 square feet.', 'There shall be a maximum height of 30 feet from grade of the street to which the billboard is oriented to the top of a billboard sign face.', 'No portable sign shall be displayed prior to obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14428', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:HOLTS_SUMMIT:GENERAL', 'Holts Summit city', 'MO', 'CITY_VERIFIED', '160 sq ft', '12 ft', 'Permit required', 'The total sign area of all such detached signs shall not exceed 160 square feet per business.', 'A shopping center master sign not located on an arterial street may have a total area of up to 64 square feet that may not exceed 12 feet in height to the topmost point, as measured from the ground at the base of the sign or from the grade ', '(a) The charge for a sign permit shall be in accordance with the current fee schedule.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14429', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:INDEPENDENCE:GENERAL', 'Independence city', 'MO', 'CITY_VERIFIED', '120 sq ft', '20 ft', 'Permit required', 'Monument Signs.** 50 square feet plus 1.0 square foot of sign area per lineal foot of street frontage up to a maximum of 120 square feet of sign area.', 'd) The maximum horizontal dimension of a roof sign may not exceed 50 percent of the width of the wall it most closely parallels or 20 feet, whichever is less.', 'year, provided that the applicant applies for an extension prior to the expiration of the original temporary sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14228', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:LEBANON:GENERAL', 'Lebanon city', 'MO', 'CITY_VERIFIED', '34 sq ft', '20 ft', 'Permit required', 'nonilluminated temporary on-premises signs pertaining to the construction, sale, or lease, of that premises, not to exceed 34 square feet in effective area in commercial or industrial areas, and not to exceed 16 square feet in effective are', '(6) All signs over 20 feet in height shall require a set of plans prepared by a professional engineer or architect and shall comply with all certi', 'The following signs shall not require the issuance of a sign permit but must be in conformance with all other sign regulations and the building code.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14230', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:MEXICO:GENERAL', 'Mexico city', 'MO', 'CITY_VERIFIED', '16 sq ft', '35 ft', 'Permit required', 'The total sign area may not exceed 16 square feet.', 'Such freestanding signs shall be erected not less than seven or more than 35 feet in height.', '(a) A permit is required for advertising signs and their structures, except as otherwise provided in this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14231', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:NEVADA:GENERAL', 'Nevada city', 'MO', 'CITY_VERIFIED', '12 sq ft', '150 ft', 'Permit required', 'Real estate signs shall not exceed 12 square feet and not exceed five feet in height above the ground, except that where such signs are located no closer than', 'Real estate signs shall not exceed 12 square feet and not exceed five feet in height above the ground, except that where such signs are located no closer than 150 feet to the property line of a residential dwelling, the maximum size shall b', 'Sign permit fee..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14233', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:NIXA:GENERAL', 'Nixa city', 'MO', 'CITY_VERIFIED', '400 sq ft', '35 ft', 'Permit required', 'The combined total of all square feet of signage located on a freestanding sign shall not exceed 400 square feet with a maximum height of 35 feet.', 'The combined total of all square feet of signage located on a freestanding sign shall not exceed 400 square feet with a maximum height of 35 feet.', '(a) No sign shall be displayed in the city limits until the city has issued a permit for it, unless it is exempt from a permit in accordance with section 113-31.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14236', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:ST_JOSEPH:GENERAL', 'St. Joseph city', 'MO', 'CITY_VERIFIED', '20 sq ft', '30 ft', 'Permit required', 'wall and freestanding signs other than those classified as "exempt signs" under this article, shall: (1) Be a maximum of 20 square feet in area when located in residential zoning districts;', 'All signs other than billboards and pole sign within 500 feet of an interstate, shall comply with the height regulations of the zoning district in which they are located, but in no case shall signs exceed 30 feet in height from grade.', '(4) Obtain a no fee sign permit;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14430', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:ST_LOUIS:GENERAL', 'St. Louis city', 'MO', 'CITY_VERIFIED', 'Total on-premises signage (except freestanding) = sign frontage x multiplier based on distance from street centerline: <', 'Ground signs shall not exceed 30 feet above grade (District F)', 'Permit required', 'The total area in square feet of all on-premises signs on a sign frontage, except for free-standing signs, shall not exceed:', 'Ground Signs. Shall not exceed thirty (30) feet above grade.', 'No person shall erect a sign not described herein above until a building permit for said sign has been issued by the Building Commissioner stating that said proposed sign complies with the rules and regulations described herein below relating to signs.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/mo/st_louis/codes/code_of_ordinances?nodeId=TIT26ZO_CH26.68COSICORE', '14078', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MO:CITY:WENTZVILLE:GENERAL', 'Wentzville city', 'MO', 'CITY_VERIFIED', '32 sq ft', '12 ft', 'Permit required', 'Temporary signs may not exceed 32 square feet in sign area, except a balloon inflatable for promotional events.', 'The sign structure shall not exceed 12 feet in overall height from average grade.', 'hin a "HD-1" Historic Downtown Core District or a "HD-2" Historic Downtown Corridor District; provided that a sign permit therefor is obtained in accordance with section 405.1220.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14229', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MS:CITY:BAY_ST_LOUIS:GENERAL', 'Bay St. Louis city', 'MS', 'CITY_VERIFIED', '30 sq ft', '75 ft', 'Permit required', 'at drive-through windows of restaurants or other food service establishments, provided that such signs shall not exceed 30 square feet in size and shall not be located in any front yard.', 'However, the zoning enforcement officer may grant a minor conditional use approval for a ground sign to be located not closer than 75 feet to another sign where a directory sign is not feasible or would be greater than 75 feet from the busi', 'All signs, regardless of whether a permit is required for such signs, shall comply with all the pertinent requirements of the building code and other construction', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14431', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MS:CITY:GULFPORT:GENERAL', 'Gulfport city', 'MS', 'CITY_VERIFIED', '4 sq ft', '3 ft', 'Permit required', 'Such a sign shall not exceed a total of 4 square feet.', 'A single external sign band may be applied to the Facade of each building, provided that such sign does not exceed 3 feet in height by any length.', 'nchored, along with a plot plan showing the proposed location, shall be submitted with an application for the sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14237', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MS:CITY:JACKSON:GENERAL', 'Jackson city', 'MS', 'CITY_VERIFIED', 'For structures within 300 ft of the street right-of-way: max 15% of each building wall; 300-400 ft: 20%; over 400 ft: 25', '35 feet (C-3 general commercial); up to 40 feet for businesses oriented toward an interstate located not more than 200 f', 'Permit required', 'Building sign (wall or canopy sign): For structures located within 300 feet from the street right-of-way on which it fronts, the sign area shall not exceed 15 percent of each building wall allowed.', 'Maximum height: Sign shall not exceed 35 feet.', 'Except for signs exempted under subsection 102-30 (9) and section 102-31 of this article, no sign shall be constructed, erected, relocated or expanded unless the owner thereof or his representative, obtains a sign permit from the building official.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ms/jackson/codes/code_of_ordinances?nodeId=COOR_CH102SI', '14079', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MS:CITY:PETAL:GENERAL', 'Petal city', 'MS', 'CITY_VERIFIED', '12 sq ft', '30 ft', 'Permit required', 'advertising the price of motor fuel, other than pump signs, shall be permitted provided that such sign shall not exceed 12 square feet of sign face per sign with an aggregate sign face area of 24 square feet per sign.', 'A form of off-premises sign with a sign face of typically greater than 300 square feet and of a height of greater than 30 feet with advertising space for businesses and services at a location other than the location of the billboard.', '*Sign permit*.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14238', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:MT:CITY:KALISPELL:GENERAL', 'Kalispell city', 'MT', 'CITY_VERIFIED', '36 sq ft', '6 ft', 'Permit required', 'The sign shall not exceed 24 square feet per sign face and the height shall not exceed 6 feet above natural grade, except for B-1 zone where the sign area shall be limited to 36 square feet per sign face and height shall not exceed 6 feet a', 'The sign shall not exceed 24 square feet per sign face and the height shall not exceed 6 feet above natural grade, except for B-1 zone where the sign area shall be limited to 36 square feet per sign face', 'Sign Permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14239', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:AHOSKIE:GENERAL', 'Ahoskie town', 'NC', 'CITY_VERIFIED', '500 sq ft', '15 ft', 'Permit required', 'for properties with less than 1,000 feet road frontage a maximum allowable sign face for all freestanding signs located on a property shall not exceed a total of 500 square feet;', 'Only one freestanding sign shall be allowed per lot and it shall not exceed 15 feet in height above natural grade level and a minimum building setback of at least 15 feet from any property line', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14240', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:COLUMBUS:GENERAL', 'Columbus town', 'NC', 'CITY_VERIFIED', '100 sq ft', '30 ft', 'Permit required', 'Any such freestanding sign shall not exceed 30 feet in height or 100 square feet in sign area.', 'Any such freestanding sign(s) shall not exceed 30 feet in height or 100 square feet in sign area.', '(3) Each application for a sign permit shall be made in writing and shall contain or have attached thereto the following information: (a) A drawing', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14249', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:FUQUAY_VARINA:GENERAL', 'Fuquay-Varina town', 'NC', 'CITY_VERIFIED', '64 sq ft', '15 ft', 'Permit required', '(1) *Sign surface area.* The maximum surface area of a menu board sign is 64 square feet.', 'A pole mounted sign greater than 15 feet in height or a ground mounted sign greater than eight feet in height.', 'Proof of value and a sign permit are required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14432', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:GREENVILLE:GENERAL', 'Greenville city', 'NC', 'CITY_VERIFIED', '12 sq ft', '40 ft', 'Permit required', 'residential zoning district, the total sign display area of any real estate sign(s) erected on any lot shall not exceed 12 square feet, unless otherwise provided herein.', '(a) Such signs shall not measure more than 400 square feet of total sign area or display surface, and the display surface shall not be more than 12 feet in the vertical dimension nor greater than 40 feet in the horizontal.', 'No sign shall be altered or replaced prior to issuance of a zoning compliance and building permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14245', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:HENDERSONVILLE:GENERAL', 'Hendersonville city', 'NC', 'CITY_VERIFIED', '20 sq ft', '18 ft', 'Permit required', 'e) Signs advertising agricultural products for sale which are produced on the premises, not to exceed 20 square feet in area.', 'b) **Freestanding signs.** Each development parcel may include no more than one freestanding sign, which shall not exceed 70 square feet in size and 18 feet in height, measured from street grade, for each thoroughfare on which the site has ', 'elopment assistance department will give written notice of the violation and reserves the right to revoke the sign permit if the sign is not brought into compliance.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14250', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:KITTY_HAWK:GENERAL', 'Kitty Hawk town', 'NC', 'CITY_VERIFIED', '36 sq ft', '20 ft', 'Permit required', '(c) *Size.* A temporary sign or banner shall not exceed 36 square feet in size.', 'Maximum sign height is 20 feet, and minimum setback is five feet;', 'A | A | A | A | A | A | A | Portable | N | N | N | N | N | N | N | N | N | N | N | Note: A = Allowed without sign permit P = Allowed only with sign permit N = Not allowed | TABLE II.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14437', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:LAKE_WACCAMAW:GENERAL', 'Lake Waccamaw town', 'NC', 'CITY_VERIFIED', '24 sq ft', '35 ft', 'Permit required', 't, lease, development or construction, located on the premises, provided: (1) Sale, rent or lease signs shall not exceed ten square feet in area; and (2) Development or construction signs shall not exceed 24 square feet in area.', 'A detached sign shall not exceed 35 feet in height.', 'addition to, or moving of any sign or part thereof, except the signs exempted in sections 24-14 and 24-37, a sign permit shall be obtained from the town building inspector’s office.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14435', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:LENOIR:GENERAL', 'Lenoir city', 'NC', 'CITY_VERIFIED', '16 sq ft', '15 ft', 'Permit required', 'Maximum sign face area (per sign): 16 sq. ft. 3.', '1107.6) | Pylon Signs (max height 15 ft.) | Monument Signs (max.', 'Prior to issuance of a sign permit, the applicant shall provide written certification from the sign manufacturer that the light intensity has be', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14242', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:LIBERTY:GENERAL', 'Liberty town', 'NC', 'CITY_VERIFIED', '2 sq ft', '3 ft', 'Permit required', 'hts; (E) Signs directing and guiding traffic on private property, but which bear no advertising matter and do not exceed 2 square feet in area.', '(b) Signs may not exceed 3 square feet in area or 3 feet in height, shall not be located within the public rights-of-way, shall be limited to 1 sign per zoning lot, where locat', '(a) No permit is required for temporary directional signs to direct traffic to the permitted use or special event;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14248', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:LINCOLNTON:GENERAL', 'Lincolnton city', 'NC', 'CITY_VERIFIED', '280 sq ft', '10 ft', 'Permit required', '(1) Maximum sign area: 280 square feet.', '| Support height (max) | 10 ft. | Sign height (max) | 6 ft.', '(a) Application approval is required prior to the issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14241', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:LUMBERTON:GENERAL', 'Lumberton city', 'NC', 'CITY_VERIFIED', '96 sq ft', '14 ft', 'Permit required', 'ide of an off-premises sign/outdoor advertising display may not exceed 672 square feet in surface area with a maximum sign face height of 14 feet and sign face width of 48 feet on interstate highways nor more than 96 square feet on all othe', '(a) A single side of an off-premises sign/outdoor advertising display may not exceed 672 square feet in surface area with a maximum sign face height of 14 feet and sign face width of 48 feet on interstate highways nor more than 96 square fe', 'or (2) A sign permit if the development activity does not involve a change in use and therefore none of the permits specified in s', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14251', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:MARION:GENERAL', 'Marion city', 'NC', 'CITY_VERIFIED', '50 sq ft', '50 ft', 'Permit required', 'Within all other non-residential districts, pole-mounted signs shall not exceed 50 square feet in sign area, and twenty (20) feet in height.', 'The sign area does not exceed 300 square feet in size and is no greater than 50 feet in height above the street grade of the adjacent interstate.', 'If an application for a sign permit is made to add new or additional signs to a property containing a nonconforming sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14244', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:NEW_BERN:GENERAL', 'New Bern city', 'NC', 'CITY_VERIFIED', '32 sq ft', '200 ft', 'Permit required', 'Real estate signs advertising commercial or industrial property shall not exceed 32 square feet in area.', 'ay the total sign surface area of a ground sign and its structural base exceed 65 square feet, or six feet in height if the lot on which the sign is located has less than 200 feet of frontage on the street toward which the sign is primarily', 'erenced in subsection (a) may be erected, moved, enlarged, or substantially altered only in accordance with a sign permit issued by the zoning administrator or his designee and a building permit issued by the chief building inspect', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14436', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:SHELBY:GENERAL', 'Shelby city', 'NC', 'CITY_VERIFIED', '325 sq ft', '12 ft', 'Permit required', 'Summary Table of Sign Standards By Sign Type Sign Type | Maximum Sign Area | Maximum Sign Height | Billboards | 325 sq. ft. | 35 ft.', 'Said sign shall not exceed 48 square feet in area, shall be a maximum of 12 feet in height, and shall be located no closer than ten feet to the street right-of-way or 15 feet to the traveled', '(A) Requests for a zoning or sign permit shall be submitted to the UDO administrator by filing an application form along with a scaled drawing of the', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14246', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:SPRING_LAKE:GENERAL', 'Spring Lake town', 'NC', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'vided there are not more than two signs for each main entrance, with a total sign area for each such entrance not to exceed 32 square feet.', 'Pole signs shall not exceed a maximum sign height of 30 feet unless specifically otherwise allowed within this article.', '(b) All ground signs for which a permit is required under this chapter shall have a facing or surface of incombustible material.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14433', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:STATESVILLE:GENERAL', 'Statesville city', 'NC', 'CITY_VERIFIED', '100 sq ft', '25 ft', 'Permit required', 'total sign area except not more than 1 projecting sign per business | 10% of each street facade not to exceed 100 sq. ft. maximum | under eave or parapet for wall, awning, marquee, window or projecting sign | Permit required.', 'each side of sign (Limited to 4 sides) | 25 ft. | Permit required 5 ft.', 'Materials required: All signs for which a permit is required by this Section, except temporary signs, shall be constructed of non-combustible material.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14247', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:TOPSAIL_BEACH:GENERAL', 'Topsail Beach town', 'NC', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'Any such sign shall not exceed a height of 30 feet or 32 square feet in sign area per side.', 'Any such sign shall not exceed a height of 30 feet or 32 square feet in sign area per side.', '(2) Signs requiring a permit shall not be erected or displayed without issuance of a sign permit from the zoning administrator.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14438', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:WAYNESVILLE:GENERAL', 'Waynesville town', 'NC', 'CITY_VERIFIED', '100 sq ft', '16 ft', 'Permit required', 'of wall frontage - maximum of 100 sq. ft. | Internal illumination permitted except within a National Register Historic District | Pedestrian Sign - 1 p', 'tall Exceptions: Ground signs are not permitted on Main Street from Church Street to Russ Avenue; Ground signs shall be limited to 16 ft.—4 ft.', 'owing permanently mounted signs and their related maximum dimensions are allowed subject to the issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14243', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NC:CITY:WESLEY_CHAPEL:GENERAL', 'Wesley Chapel village', 'NC', 'CITY_VERIFIED', '40 sq ft', '10 ft', 'Permit required', 'Sign face shall not exceed 40 square feet and does not include the sign support structure.', '| 1 | Sign structures must be 10 feet from adjacent lot line, no more than 5 feet in height, 25 sq.', 'A sign permit will be issued if the village’s Planning and Zoning Administrator deems that the proposed sign(s) is in compl', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14434', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ND:CITY:DICKINSON:GENERAL', 'Dickinson city', 'ND', 'CITY_VERIFIED', '100 sq ft', '30 ft', 'Permit required', '(i) The maximum allowable aggregate sign area for each ground sign shall not exceed one square foot for each linear foot of public street frontage on the street where the sign is located or 100 square feet, whichever is less.', 'A pylon sign shall not exceed 30 feet, or 50 in height if within 100 feet of I-94 rights-of-way.', 'The City may deny any application for a sign permit in the extraterritorial area in the event that the applicant therefore is not permitted to build the structur', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14253', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ND:CITY:FARGO:GENERAL', 'Fargo city', 'ND', 'CITY_VERIFIED', 'In general commercial (GC/GC-type) districts, aggregate sign face area per parcel shall not exceed 2.5 sq ft per linear ', 'Governed by setback steps: 25 ft at 0-25 ft from property line; 35 ft at 25-100 ft; 50 ft at 100+ ft; 60 ft adjacent to ', 'Permit required', 'In all zoning districts other than the foregoing, the aggregate sign face area allowed per parcel shall not exceed 2. 5 square feet of signage per one linear foot of street frontage or 30 % of the façade of the primary structure, whichever is greater.', 'Step 1 | 0 feet to 25 feet | 25 feet Step 2 | 25 feet to 100 feet | 35 feet Step 3 | 100 plus feet | 50 feet Step 4 * | Adjacent to Interstate | 60 feet', 'Permits shall be required for all signs unless a sign is exempt as provided by Section 20-1306 .', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/nd/fargo/codes/code_of_ordinances?nodeId=FARGO_MUNICIPAL_CODECIFANODA_CH20LADECO_ART20-13FASICO', '14080', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:ND:CITY:MANDAN:GENERAL', 'Mandan city', 'ND', 'CITY_VERIFIED', '20 sq ft', '40 ft', 'Permit required', '(4) Maximum sign area of 20 square feet.', '(1) No billboard sign shall exceed a height of 40 feet above the lot grade of the adjacent roadway.', '(c) *Application for permit.* An application for issuance of a sign permit shall be submitted to the City of Mandan Building Department.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14252', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NE:CITY:GRAND_ISLAND:GENERAL', 'Grand Island city', 'NE', 'CITY_VERIFIED', '800 sq ft', '50 ft', 'Permit required', 'In any event, the maximum square footage of any ground sign shall not exceed 800 square feet per side, regardless of frontage feet.', 'The distance between the electrical outlet receptacle and the mobile sign shall not exceed 50 feet and the cord shall not be placed upon any ground or ground-surfacing that is specifically designed to accommo', '9488, effective 06-17-2014) 31-2 Sign Permit; License; Requirements.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14439', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NE:CITY:HOLDREGE:GENERAL', 'Holdrege city', 'NE', 'CITY_VERIFIED', '32 sq ft', '150 ft', 'Permit required', '(b) Uses, other than dwellings, permitted in the district: One on-premises wall sign, not to exceed 32 square feet of sign area per building facade or, one on-premises ground sign not exceeding 32 square feet in area for eac', 'If such sign is a combination of the two signs of over 150 feet frontage, it may be increased to 150 square feet in area and 45 feet in height; provided, it is 50 feet from other premises; (b) On-premises wall signs are permitted.', 'Temporary on premises signs are only permitted upon issuance of a sign permit and shall be issued for a maximum of 60 days per calendar year for each business establishment.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14255', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NE:CITY:LINCOLN:GENERAL', 'Lincoln city', 'NE', 'CITY_VERIFIED', '150 sq ft', '8 ft', 'Permit required', 'are feet in sign area; on an original tract of more than ten acres, no more than two signs, which signs shall not exceed a composite size of 150 square feet in sign area and no one sign shall exceed 100 square feet in sign area.', 'beginning 150 feet west of 9th Street and continuing to the western boundary of the B-4 District, the maximum height of any freestanding signs (whether inside or outside the front yard) is 8 feet tall.', 'A sign permit for the installation of banners is required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14254', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NE:CITY:NORTH_PLATTE:GENERAL', 'North Platte city', 'NE', 'CITY_VERIFIED', '1300 sq ft', '135 ft', 'Permit required', '| (b) Maximum sign surface area 1,300 square feet.', '| (c) Maximum sign height 135 feet.', '3680, § 1, 3-6-2007) § 154.024 SIGN PERMIT REQUIRED; EXCEPTIONS..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14440', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NH:CITY:MOULTONBOROUGH:GENERAL', 'Moultonborough', 'NH', 'CITY_VERIFIED', '5 sq ft', '20 ft', 'Permit required', '5.3.3 Each commercial site is allowed one (1) double faced marquee sign, not to exceed 5 square feet, affixed to the main signboard.', '5.2.4 The height of any free-standing sign shall not exceed 20 feet above surrounding road grade or two (2) feet above the roof ridge of any building to which it is affixed.', '6 Temporary Signs, Banners, Flags and Posters:.........................................................27 5.7 Sign Permit Procedures and Enforcement.', 'MUNICIPAL_CONDITIONAL', 'https://www.moultonboroughnh.gov/232/Ordinances-Policies', '14051', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NH:CITY:NASHUA:GENERAL', 'Nashua city', 'NH', 'CITY_VERIFIED', '125 sq ft', '15 ft', 'Permit required', 'The maximum sign area shall be further reduced to 125 square feet if a roof or freeway-oriented sign is utilized.', '(2) Each master planned development may have one common freestanding sign denoting the name of the facility not exceeding 80 square feet per side and with bottom panel not less than five feet above road level and a maximum height of 15 feet', 'No sign may be established without a sign permit issued by the Administrator, unless exempted by this subsection.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14256', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NJ:CITY:CAMDEN:GENERAL', 'Camden city', 'NJ', 'CITY_VERIFIED', '24% of facade', '10 ft', 'Permit required', '(b) The gross surface area of a wall sign shall not exceed 5% of the area of the building wall, including doors and windows, to which the sign is to be affixed or 24 square feet, whichever is smaller.', 'old on the premises, including any special company or brand name, insignia or emblem, provided that each such sign shall not exceed 30 square feet in area on each side and shall be placed not less than 10 feet within the property line and n', '(14) All signs must have a valid, current sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14259', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NJ:CITY:FRANKLIN:GENERAL', 'Franklin borough', 'NJ', 'CITY_VERIFIED', '24 sq ft', '25 ft', 'Permit required', 'mounted sign shall meet all of the standards for the primary wall sign with the following exceptions: (a) The maximum permitted sign area shall be no greater than 24 square feet.', '(1) A billboard display area shall not exceed 50 feet in height above the elevation of the outside stripe of the nearest portion of the adjoining highway, nor shall it be less than 25 feet from grade.', '(7) Application for a temporary sign permit shall be submitted to the Zoning Officer.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14257', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NJ:CITY:HIGH_BRIDGE:GENERAL', 'High Bridge borough', 'NJ', 'CITY_VERIFIED', '30 sq ft', '15 ft', 'Permit required', '(d) The maximum sign area shall be 30 square feet.', '(2) Approved multifamily residential developments may display one freestanding (ground type) identification sign at each street entrance to the development, designating only the name of the development, provided that said sign shall not exc', 'Modification to an existing sign other than a name change will require a new sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14441', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NJ:CITY:NEWARK:GENERAL', 'Newark city', 'NJ', 'CITY_VERIFIED', '20 sq ft', '110 ft', 'Permit required', 'One special event sign shall be permitted per property and the sign shall not exceed 20 square feet in area.', 'Such signs shall be prohibited in the Downtown Business District on buildings under 110 feet in height.', 'se exempted in subsections 41:9-2 and 41:9-3 above shall be placed, constructed, erected or modified unless a sign permit shall have been obtained from the Zoning Officer and, where required by the New Jersey Uniform Construction C', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14258', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NJ:CITY:PARAMUS:GENERAL', 'Paramus borough', 'NJ', 'CITY_VERIFIED', '100 sq ft', '35 ft', 'Permit required', 'Buildings containing 10 or more tenants may have one directory sign containing a maximum of 100 square feet of sign area.', '(c) The maximum permitted height of a multiple message billboard sign shall not exceed the maximum height for a principal structure permitted in the subject zone where the billboard sign is located or a height of 35 feet at its highest poin', 'ng Signage Officer, Borough police officers and/or any authorized Borough employee may at any time revoke any sign permit in respect to a sign erected, altered, relocated or reconstructed in violation of the provisions of this chap', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14260', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NM:CITY:LAS_VEGAS:GENERAL', 'Las Vegas city', 'NM', 'CITY_VERIFIED', '500 sq ft', '20 ft', 'Permit required', 'opening, nor project beyond the ends or top of the wall to which it is attached, and any one wall sign shall not exceed an area of 500 square feet.', 'It shall be unlawful to erect any ground sign whose total height is greater than 20 feet above the level of the street upon which the sign faces, or above the adjoining ground level, if such ground', 'No sign permit shall be issued until the Board has approved the sign through a separate certificate of approval or as part o', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14442', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NM:CITY:RIO_RANCHO:GENERAL', 'Rio Rancho city', 'NM', 'CITY_VERIFIED', '32 sq ft', '16 ft', 'Permit required', '(1) There is no limit on the number of signs permitted; however, the maximum total sign area may not exceed 32 square feet.', '(d) Multi-tenant commercial center signs are limited to 100 square feet in area and 16 feet in height.', '(1) A conditional use permit is required for a digital off-premises sign and shall be valid for 10 years.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14443', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NM:CITY:ROSWELL:GENERAL', 'Roswell city', 'NM', 'CITY_VERIFIED', '20 sq ft', '35 ft', 'Permit required', 'gn is one-half square feet of sign area for every one linear foot of building or lease space frontage up to a maximum of 20 square feet.', 'Free standing signs shall not exceed 35 feet in height from natural grade to the highest point of the sign and have a minimum clearance of ten feet above ground fro', 'A permit is required for all temporary signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14261', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NM:CITY:RUIDOSO:GENERAL', 'Ruidoso village', 'NM', 'CITY_VERIFIED', '32 sq ft', '35 ft', 'Permit required', 'Off-premises sign areas shall not exceed 32 square feet.', 'A freestanding sign shall not exceed 35 feet in height, and must have at least eight feet between the base of the sign and the ground, and may not restric', '(a) A sign permit shall be issued for all signs regulated by this division and shall be maintained on the premises where the si', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14262', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NV:CITY:CARSON:GENERAL', 'Carson City', 'NV', 'CITY_VERIFIED', '36 sq ft', '6 ft', 'Permit required', 'map, which has 2 or more street frontages is allowed 1 additional freestanding monument type sign which does not exceed a maximum of 6 feet in height and a maximum of 36 square feet in sign area on the secondary frontage.', 'l Classification map, which has 2 or more street frontages is allowed 1 additional freestanding monument type sign which does not exceed a maximum of 6 feet in height and a maximum of 36 square feet in sign area on the secondary frontage.', 's all other requirements for freeway-oriented signs may be reviewed and approved administratively through the sign permit process.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14263', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NV:CITY:RENO:GENERAL', 'Reno city', 'NV', 'CITY_VERIFIED', '1 sq ft of sign area per lineal foot of business frontage, not to exceed 400 sq ft per business; minimum 40 sq ft per bu', '8'' maximum; if parcel is ≥ one acre, maximum height is 35'' (GC district)', 'Permit required', '1 sq. ft. of sign area per lineal foot of business frontage not to exceed 400 sq. ft. per business. Notwithstanding above, at a minimum, each business shall be allowed 40 sq. ft. of sign area.', '8'' maximum If the parcel is ≥ one acre, freestanding sign maximum height is 35''', 'Except as otherwise provided, no person may erect, enlarge, alter (except for normal maintenance), or relocate within the city, any sign without first having obtained a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/nv/reno/codes/land_development_code?nodeId=CH18.05SI', '14081', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:AUBURN:GENERAL', 'Auburn city', 'NY', 'CITY_VERIFIED', '16 sq ft', '5 ft', 'Permit required', 'hip, libraries, museums, schools, private clubs or societies, and other public or semipublic uses which shall not exceed 16 square feet in area, and shall be located on the premises of such institution provided that signs are located not cl', '(4) Canopy signs shall not exceed 1.5 feet in height or the height of vertical thickness of the canopy, whichever is greater.', 'In cases where a single property or structure requires more than one sign permit, a sign site plan will be required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14274', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:AVON:GENERAL', 'Avon village', 'NY', 'CITY_VERIFIED', '24 sq ft', '10 ft', 'Permit required', 'gn for a roadside stand selling agricultural produce grown on the premises in season, provided that such sign not exceed 24 square feet and be set back at least 10 feet from the public right-of-way, and such sign shall be removed following ', '(4) One temporary sign for a roadside stand selling agricultural produce grown on the premises in season, provided that such sign not exceed 24 square feet and be set back at least 10 feet from the public right-of-way, and such sign shall b', 'Subsequent to obtaining a permit, no permit shall be required for a sign to be repainted or repaired.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14264', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:BINGHAMTON:GENERAL', 'Binghamton city', 'NY', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', '(1) Maximum sign area: 32 square feet.', '(2) Minimum height at the bottom of the sign: 10 feet above grade.', 'Sign permit required; fees.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14276', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:CORTLAND:GENERAL', 'Cortland city', 'NY', 'CITY_VERIFIED', '100 sq ft', '20 ft', 'Permit required', '(4) For pole signs 20 feet or higher, the maximum sign area shall not exceed 100 square feet.', 'least 35,000 square feet of leasable area, but less than 50,000 square feet of leasable area: (a) One ground sign not exceeding 100 square feet in area and 20 feet in height.', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14270', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:FULTON:GENERAL', 'Fulton city', 'NY', 'CITY_VERIFIED', '250 sq ft', '24 ft', 'Permit required', 'd, provided that the total aggregate square foot area of the signs on any building roof facing a street shall not exceed one square foot in area for each linear foot of frontage actually occupied by such use, but not to exceed 250 square fe', '(3) The height of such signs shall not exceed 24 feet in height above the average grade within six feet of the base of such signs.', 'r signs without first having obtained both written sign approval from the City Planning Commission, a written sign permit from the City Codes Enforcement Officer and a certificate of sign compliance for such sign or signs (except w', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14269', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:HUDSON:GENERAL', 'Hudson city', 'NY', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', 'ermitted related solely to each business conducted on the premises, provided that the area of each sign shall not exceed 12 square feet.', 'No sign or advertising material shall exceed five feet in height or 12 feet in width exclusive of the name of the establishment exhibiting such marquee.', 'All ground signs for which a permit is required under this chapter shall have a surface or facing of incombustible material or be of approved combustible mat', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14265', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:ITHACA:GENERAL', 'Ithaca city', 'NY', 'CITY_VERIFIED', '100 sq ft', '22 ft', 'Permit required', 'No individual sign may exceed 50 square feet, with the total signage not to exceed 100 square feet.', 'Within the total allowable signage, each place of business may have no more than one freestanding sign or structure erected for the purpose of advertising a business, products and/or services, with a maximum height of 22 feet, including fra', 'the requirements to conform, and from other requirements of this chapter, provided that an approved historic sign permit is obtained in accordance with the following: A.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14266', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:KINGSTON:GENERAL', 'Kingston city', 'NY', 'CITY_VERIFIED', '30 sq ft', '40 ft', 'Permit required', '(2) ROOF SIGNS shall not exceed an area of 30 square feet per sign face.', 'rom a public street, shall be permitted the following signs in addition to all others permitted herein: [1] A sign not to exceed an area of 400 square feet at or near each entrance; and [2] One freestanding tower sign not to exceed 1,000 sq', 'An ELECTRONIC SIGN installed with a sign permit prior to the effective date of the adoption of this chapter is permitted to remain until the sign is replaced', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14273', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:NEW_YORK:GENERAL', 'New York city', 'NY', 'CITY_VERIFIED', '12 sq ft', '4 ft', 'Permit required', 'A ground sign offering the sale or rental of the premises on which it is erected, provided the sign does not exceed 12 square feet (1.1 m²) in area, and is removed immediately upon such sale or rental; 4.', 'The temporary sign shall be limited to a maximum height of 4 feet (1219 mm) and shall not exceed the square footage of the obscured lawful sign; 3.', 'The circumstances in which a permit is required for the installation of an accessory sign; 3.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14445', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:OLEAN:GENERAL', 'Olean city', 'NY', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'Institutional signs shall not exceed 32 square feet in size nor shall there be more than one such sign per institution..', 'The sign shall not be more than 10 feet in height as measured from the ground.', 'A sign permit shall be required before any sign or billboard may be erected, altered, reconstructed or displayed within the', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14271', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:ONEONTA:GENERAL', 'Oneonta city', 'NY', 'CITY_VERIFIED', '2 sq ft', '2 ft', 'Permit required', 'On each frontage, one wall sign, not to exceed an area based on 1 1/2 square feet of sign area per linear foot of that frontage but not exceeding 80 square feet.', 'The sign may not exceed five square feet on either side and must not exceed 3 1/2 feet in height.', 'g or canopy signs displaying the name of a shop, store or bona fide business are permitted upon approval of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14268', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:OWEGO:GENERAL', 'Owego village', 'NY', 'CITY_VERIFIED', '100 sq ft', '12 ft', 'Permit required', 'more than either one ground sign or one roof sign may be erected, which sign shall have an area not to exceed 100 square feet, which area shall be included in computing the maximum area of 175 square feet.', '(3) The maximum height of any gateway sign structure shall not exceed 12 feet above adjacent grade.', '[Added 2-23-1982] (6) Issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14277', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:PLATTSBURGH:GENERAL', 'Plattsburgh city', 'NY', 'CITY_VERIFIED', '75 sq ft', '16 ft', 'Permit required', '(a) A building may have more than one wall sign, but the total sign area of all wall signs shall not exceed the greater of 75 square feet, or a total sign area equal to two square feet per linear foot of the side of a building that fronts o', '(6) One sign with information about a construction project, not exceeding 96 square feet in area and 16 feet in height, erected not sooner than six months before the commencement of construction and removed upon comple', 'Sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14275', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:SARANAC_LAKE:GENERAL', 'Saranac Lake village', 'NY', 'CITY_VERIFIED', '10 sq ft', '10 ft', 'Permit required', 'ceed 50 square feet, except that ground signs identifying a shopping center or complex may have an additional 10 square feet per business for use as a directional sign, with a maximum of a total of 70 square feet for the complex or center;', 'wall or extend above the second-floor windowsill line; and (d) No wall sign shall be attached to a wall at a height of less than 10 feet above the sidewalk or ground.', 'A sign permit granted under the regulations of this section may be transferred, providing the sign remains unchanged.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14444', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:SPECULATOR:GENERAL', 'Speculator village', 'NY', 'CITY_VERIFIED', '20 sq ft', '18 ft', 'Permit required', 'Maximum sign area: 20 square feet.', 'Maximum distance between vertical supports shall not exceed 64 inches and maximum height of sign shall not exceed 18 feet above grade level.', 'ct, enlarge, move or convert any sign in the Village, or cause the same to be done, without first obtaining a sign permit for each such sign from the Code Enforcement Officer as required by this Code.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14272', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:NY:CITY:WATERTOWN:GENERAL', 'Watertown city', 'NY', 'CITY_VERIFIED', '10 sq ft', '20 ft', 'Permit required', 'Temporary signs may not exceed 10 square feet of sign area in the R District.', '(2) Where allowed, the top of a freestanding sign shall be no greater than 20 feet above the ground in every district except the Commercial District in which it can extend up to 50 feet above', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14267', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:ASHLAND:GENERAL', 'Ashland city', 'OH', 'CITY_VERIFIED', '100 sq ft', '100 ft', 'Permit required', 'acant commercial or industrial land shall be limited to one sign per street front, and each sign shall be not greater than six feet in height, and thirty-two square feet for property in Residential zones, or 100 square feet in all other zon', 'ustrial parks, two monument-style free-standing signs not exceeding fifty percent (50%) each of the permitted height and area, and spaced not closer than 100 feet to any other free-standing identification sign, shall be permitted to be allo', '(5) No portable sign shall be displayed prior to obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14285', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:ATHENS:GENERAL', 'Athens city', 'OH', 'CITY_VERIFIED', '25 sq ft', '15 ft', 'Permit required', 'The maximum permitted free-standing sign area in the (R-3) Zone, shall be 25 square feet.', 'is chapter, provided that no such sign exceeds three square feet in a single-face sign area or is closer than 15 feet to any side lot line, and provided that no directional sign exceeds three feet in height top of sign.', '(M) Sign application and permit: (1) A sign permit shall be required for all signs, other than real estate, rental/property management and political signs, in a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14286', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:BREWSTER:GENERAL', 'Brewster village', 'OH', 'CITY_VERIFIED', '20 sq ft', '15 ft', 'Permit required', 'Such sign shall not exceed 20 square feet in area and shall be restricted to the premises.', 'No sign shall project into the right-of-way of any dedicated street; (4) One non-pole type freestanding sign shall be permitted on the premises of a business or industry provided that said sign shall not exceed ten feet in overall height, i', 'event, and will not have to comply with division (B)(3) above under conditions of display; and (10) No fee or permit is required for a special event sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14292', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:CAMBRIDGE:GENERAL', 'Cambridge city', 'OH', 'CITY_VERIFIED', '100 sq ft', '15 ft', 'Permit required', 'The maximum sign area for a free-standing sign is one square foot of sign area per linear foot of lot frontage, up to a maximum of 100 square feet.', 'permitted per building regardless of the number of businesses located in the building and such free-standing sign (with the exception of highway signs described below) may not exceed 15 feet.', 'r square feet in size which promote special business sales, promotions or occasions shall require a temporary sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14284', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:CHARDON:GENERAL', 'Chardon city', 'OH', 'CITY_VERIFIED', '75 sq ft', '10 ft', 'Permit required', 'Notwithstanding any provision of this Section, the area of any freestanding sign shall not exceed 75 square feet.', '| Equal to height of sign | 10 ft. | b.', 'Passed 5-9-91.) 1127.39 SIGN PERMIT FEES..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14287', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:CINCINNATI:GENERAL', 'Cincinnati city', 'OH', 'CITY_VERIFIED', '24 sq ft', '6 ft', 'Permit required', 'all zoning districts, only one such sign is allowed per site per street frontage, and is limited in size to a maximum total sign face area of 24 square feet and 12 square feet for any single sign face.', '(5) Changeable Copy Signs may be Erected as a Ground or Wall Sign only and Must Comply with the Following: (A) Maximum Area Per Sign Face: 24 square feet (B) Maximum Number of Sign Faces: 2 (C) Maximum Number: 1 per building (D) Maximum Sig', 'The outdoor advertising construction permit is required in addition to a building permit and any other permit or license required by law or ordinance.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14279', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:COLUMBUS:GENERAL', 'Columbus city', 'OH', 'CITY_VERIFIED', '10 sq ft', '40 ft', 'Permit required', 'A temporary permit shall be required to authorize the installation of any temporary sign with a graphic area larger than 10 square feet.', 'A building up to and including 40 feet in height may display a roof sign in lieu of other permanent wall signs allowed by this chapter.', 'A certificate of zoning clearance and installation permit shall be required for the installation or refacing of any nonilluminated permanent sign over ten square feet in graphic area an', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14278', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:COMMERCIAL_POINT:GENERAL', 'Commercial Point village', 'OH', 'CITY_VERIFIED', '400 sq ft', '20 ft', 'Permit required', 'The total wall sign area of any building may not exceed 400 square feet.', 'For each additional three feet setback from the street right-of-way line, an additional one foot in height will be permitted for a freestanding sign up to a maximum of 20 feet high.', 'Comprehensive development signage requires the approval of Council before a sign permit may be issued by the Planning and Zoning Administrator, pending compliance with all applicable sections of th', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14451', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:GAMBIER:GENERAL', 'Gambier village', 'OH', 'CITY_VERIFIED', '30 sq ft', '12 ft', 'Permit required', 'District may be used for display of general commercial advertising, provided that the area of such sign does not exceed 30 square feet.', '(4) All signs, except temporary signs, shall have no more than a one to three height-to-width or width-to-height ratio; (5) Freestanding signs shall not exceed 12 feet in height;', 'This section is not applicable to political campaign headquarters signs which shall require a temporary sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14280', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:HILLSBORO:GENERAL', 'Hillsboro city', 'OH', 'CITY_VERIFIED', '25 sq ft', '30 ft', 'Permit required', 'located in residential zoning districts may be permitted to have one wall sign subject to the following: (a) Maximum wall sign area is 25 square feet;', '(2) Maximum height for pole signs is 30 feet.', '2023-28, passed 9-14-2023) § 155.129 SIGNS NOT REQUIRING A SIGN PERMIT..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14290', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:HUBER_HEIGHTS:GENERAL', 'Huber Heights city', 'OH', 'CITY_VERIFIED', '75 sq ft', '25 ft', 'Permit required', 'The second major development sign, where permitted, may not exceed 75 square feet of sign area per sign face.', '(2) Such a sign shall not exceed 25 feet in height.', 'A sign permit for any permanent or temporary sign in this section shall not be required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14448', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:IRONTON:GENERAL', 'Ironton city', 'OH', 'CITY_VERIFIED', '12 sq ft', '24 ft', 'Permit required', 'Signs shall not exceed six square feet face area or 12 square feet total area for each sign.', 'One temporary sign on each premises, nonilluminated and not exceeding 12 square feet in face area or 24 feet in total area.', 'The fee for each sign permit shall be ten dollars ($10.00).', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14282', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:LOGAN:GENERAL', 'Logan city', 'OH', 'CITY_VERIFIED', '36 sq ft', '12 ft', 'Permit required', '(2) The total display area of a menu board sign shall not exceed 36 square feet.', 'For each additional three feet setback from the street right-of-way line, an additional one foot in height will be permitted for a monument sign up to a maximum of 12 feet in sign height.', '(2) A sign permit issued for a banner sign shall only be issued for a period of 30 days.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14283', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:MARYSVILLE:GENERAL', 'Marysville city', 'OH', 'CITY_VERIFIED', '30 sq ft', '6 ft', 'Permit required', 'more than two sign panels, then 30 square feet total for all sign panels | - | Maximum Height from Grade Level to Sign Top Edge (including sign support structure) | 6 feet | 8 feet for single post', 'o sign panels | 12 square feet per sign panel up to two sign panels | 12 square feet per sign panel up to two sign panels | 12 square feet per sign panel up to two sign panels; more than two sign panels, then 30 square feet total for all si', 'An applicant for a sign permit bears the sole burden of calculating all sign measurements and proving that each proposed sign complies with', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14294', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:MCCOMB:GENERAL', 'McComb village', 'OH', 'CITY_VERIFIED', '50 sq ft', '30 ft', 'Permit required', 'Lots with less than 100 lineal feet of frontage shall be limited to a maximum sign area of 50 square feet.', 'Signs shall not be higher than 30 feet in height.', 'No sign shall be erected, altered or relocated without a permit issued by the Village Administrator except as otherwise provided herein.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14291', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:MENDON:GENERAL', 'Mendon village', 'OH', 'CITY_VERIFIED', '20 sq ft', '40 ft', 'Permit required', 'a nonconforming use shall be permitted on the same premises of such use, provided the area of such sign does not exceed 20 square feet.', '(H) Free-standing signs shall not be over 40 feet in height, shall have its base located off the street right-of-way line, shall be at least 14 feet above the sidewalk;', '(A) A separate permit shall be required for the erection of signs regulated in this chapter, except that no permit shall be required for marquee sign', 'MUNICIPAL_CONDITIONAL', 'https://www.villageofmendon.com/files/zoning/zoning_code%20original.pdf', '14048', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:MONROE:GENERAL', 'Monroe city', 'OH', 'CITY_VERIFIED', '48 sq ft', '3 ft', 'Permit required', 'e plaques placed by a local, state, or federally recognized historical agency, or a government entity, with a maximum sign area of 48 square feet and maximum height of six feet; 4.', 'All such signs located on corner lots or intersections and greater than 3 feet in height shall not be placed inside the sight triangle as described in Table 1202.11-1, Measurements.', 'The following signs do not require a sign permit from the Director.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14281', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:NEW_CARLISLE:GENERAL', 'New Carlisle city', 'OH', 'CITY_VERIFIED', '24 sq ft', '15 ft', 'Permit required', '(3) The total sign area of a ground sign shall not exceed 24 square feet per sign face or 48 square feet in total sign area.', '(4) Ground or pole-mounted signs shall not exceed a height of 15 feet at the minimum sign setback of ten feet.', 'of signs, and a change in the message on a changeable copy sign, shall not be deemed alterations requiring a sign permit, with the exception stated in division (u) above.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14450', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:NORTH_RIDGEVILLE:GENERAL', 'North Ridgeville city', 'OH', 'CITY_VERIFIED', '65 sq ft', '15 ft', 'Permit required', '(2) The maximum sign area of an individual monument sign shall be 65 square feet if the sign does not exceed a height of eight (8) feet or a maximum sign area of 50 square feet if the sign does not exceed a height of ten (10) feet.', '(e) Signs supported by or suspended from a building shall hang so as to maintain a minimum clear height of eight (8) feet above a pedestrian path and 15 feet above a vehicular path.', '6087-2023 on 7/24/2023 1286.06 Sign permit requirement and exemptions (a) *Sign Permit Required*.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14446', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:ST_PARIS:GENERAL', 'St. Paris village', 'OH', 'CITY_VERIFIED', '15 sq ft', '50 ft', 'Permit required', 'a nonconforming use shall be permitted on the same premises of such use; provided the area of such sign does not exceed 15 square feet.', 'Pole signs of symbolical design shall be permitted for business establishments; provided no part of such sign shall project into the right-of-way of any street or highway; the maximum area of any face of such sign shall not exceed 30 square', 'A separate permit shall be required for the erection of signs regulated in this subchapter, except that no permit shall be required for temporary', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14447', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:STRASBURG:GENERAL', 'Strasburg village', 'OH', 'CITY_VERIFIED', '100 sq ft', '30 ft', 'Permit required', 'Such sign shall be a maximum of 30 feet in height, having a maximum total sign area of 100 square feet with no portion of the sign located closer than ten feet to any street right-of-way line.', 'Such sign shall be a maximum of 30 feet in height, having a maximum total sign area of 100 square feet with no portion of the sign located closer tha', 'The types of signs described below are allowed with a sign permit, subject to the regulations of this chapter.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14293', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:TOLEDO:GENERAL', 'Toledo city', 'OH', 'CITY_VERIFIED', '4 sq ft', '3 ft', 'Permit required', 'Pole-mounted directional signs are limited to 3 feet, 6 inches in height and 4 square feet of sign face area.', 'Pole-mounted directional signs are limited to 3 feet, 6 inches in height and 4 square feet of sign face area.', 'A Sign Permit is required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14289', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:VAN_WERT:GENERAL', 'Van Wert city', 'OH', 'CITY_VERIFIED', '150 sq ft', '10 ft', 'Permit required', '(4) Free-standing signs not over 30 feet in height, having a maximum total sign area of 150 square feet and located not closer than 10 feet to any street right-of-way line and not closer than 100 feet to any adjoi', '(4) Free-standing signs not over 30 feet in height, having a maximum total sign area of 150 square feet and located not closer than 10 feet to any street right-of-way line and not closer than 100 feet to any adjoining lot line may be erecte', '1575, passed 12-10-1934) (C) *Sign permit.* No person shall erect any signboard or hang any sign extending into the street more than 3 feet from the bu', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14449', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:WELLSTON:GENERAL', 'Wellston city', 'OH', 'CITY_VERIFIED', '16 sq ft', '75 ft', 'Permit required', 'dicate the sale, development, rental or lease of a particular structure or land area, provided such sign does not exceed 16 square feet in area.', 'The area of a freestanding sign shall not exceed 75 feet in the CB District, and 50 feet in the SU and I Districts.', '(B) *Action on sign permit.* The Zoning Inspector shall issue a sign permit upon submittal of a completed application and payment of app', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14295', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OH:CITY:WILMINGTON:GENERAL', 'Wilmington city', 'OH', 'CITY_VERIFIED', '20 sq ft', '12 ft', 'Permit required', '(4) The sign face of a changeable copy sign shall not exceed 50 percent of the total sign area or 20 square feet, whichever is less.', 'Maximum sign height is 12 feet.', 'een permitted for 120 days, in order for the sign to remain it must be brought forward for a permanent ground sign permit and meet the standards required of a permanent ground sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14288', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:ADA:GENERAL', 'Ada city', 'OK', 'CITY_VERIFIED', '750 sq ft', '20 ft', 'Permit required', 'opening, nor project beyond the ends or top of the wall to which it is attached, and any one wall sign shall not exceed an area of 750 square feet, except with special permission of the inspection department.', 'and (11) Temporary bulletin boards or signs not exceeding 20 feet in height and 30 feet in length which are installed solely for the purpose of advertising any subdivision and which wil', '(b) No person shall do any of the following without a permit, provided that no permit shall be required for any action or event sponsored by the city: (1) Display any advertising signs or other advertising matter,', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14296', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:BROKEN_ARROW:GENERAL', 'Broken Arrow city', 'OK', 'CITY_VERIFIED', '64 sq ft', '20 ft', 'Permit required', '**Freestanding signs.** Freestanding signs must not exceed eight feet in height and 64 square feet in display area.', 'The height of freestanding signs shall be measured from the grade where the sign is located and shall not exceed 20 feet in height except as modified by the following: additional height may be granted for additional setbacks, meas', 'This section establishes signs which are exempt from regulation or do not require a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14453', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:DURANT:GENERAL', 'Durant city', 'OK', 'CITY_VERIFIED', '32 sq ft', '12 ft', 'Permit required', 'The sign shall have a maximum area of 32 square feet.', 'No sign shall encroach into a public right-of-way, except that a blade/bracket sign attached to a building facade may project a maximum of three feet over a public sidewalk, if the lowest part of the sign is at least 12 feet above the sidew', 'e resulting sign will not be in conformance in all respects with the provisions of the signage regulations, a sign permit may be issued to allow replacement, alteration, or relocation on the same parcel of a legal nonconforming sig', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14299', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:GUTHRIE:GENERAL', 'Guthrie city', 'OK', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', '(3) Subdivision directional signs will be subject to the following: (a) Signs shall be a maximum size of 32 square feet.', '(2) Except or unless otherwise provided herein no sign or sign structure shall exceed a maximum permitted height of 30 feet.', '3215, passed 10-18-10) § 4-170 SIGN PERMIT REQUIRED..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14297', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:GUYMON:GENERAL', 'Guymon city', 'OK', 'CITY_VERIFIED', '24 sq ft', '30 ft', 'Permit required', '(3) Signs identifying any of the following uses shall be allowed, subject to a maximum sign area of 24 square feet and not more than one such sign per lot.', '(c) No pole or other type of ground sign shall exceed a height of 30 feet.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14298', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:OKLAHOMA_CITY:GENERAL', 'Oklahoma City city', 'OK', 'CITY_VERIFIED', 'Ground signs (I-High: C-4, C-HC, TP, I-2, I-3): 1 sf per 1 lf of frontage, max varies by street type up to 300 sf fronti', 'Ground signs vary by street type and district: e.g. C-High fronting highway 40'', I-High fronting highway 50''; C-Medium f', 'Permit required', '* Individual or aggregate uses abutting a highway are allowed 200 sf regardless of frontage, up to the maximum provided in the applicable district as calculated above.', 'Fronting highway 12'' 20'' 30'' 40'' 50'' 20''', 'A permit from the Director is required before any person: 1. displays, erects, structurally alters or relocates any sign; or 2. removes or demolishes a sign.', 'MUNICIPAL_CONDITIONAL', 'https://www.okc.gov/Services/Permits/Sign-Permits', '14084', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:PRYOR_CREEK:GENERAL', 'Pryor Creek city', 'OK', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'Signs allowed in the CO District may not exceed 32 square feet in area or three-tenths square feet of sign area per linear foot of street frontage, whichever is greater, bu', 'Off-premises outdoor advertising signs may not exceed 30 feet in height.', '(b) A promotional sign permit may be issued for a maximum 14-day period.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14452', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OK:CITY:TULSA:GENERAL', 'Tulsa city', 'OK', 'CITY_VERIFIED', '3 sq ft per linear foot of building wall to which they are attached (no separate absolute cap; wall signs not counted ag', '25 ft on lots with major street frontage; up to 40 ft if set back 1 ft per foot over 25 ft; up to 50 ft if lot abuts a f', 'Permit required', 'Wall signs may not exceed an aggregate area of more than three (3) square feet per linear foot of building wall to which they are attached.', 'On-premise projecting signs and freestanding signs on lots with frontage on major streets may not exceed twenty-five (25) feet in height, except that a maximum height of forty (40) feet is allowed if the sign is set back from the planned right-of-way line at least one foot for ea', 'Any person proposing to erect any sign requiring a sign permit must submit a sign permit application to the development administrator.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ok/tulsa/codes/code_of_ordinances?nodeId=COOR_TIT42ZOCO_CH60SI', '14085', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:EUGENE:GENERAL', 'Eugene city', 'OR', 'CITY_VERIFIED', '40 sq ft', '7 ft', 'Permit required', 'ercial sign standards shall apply the following size limitations: (a) Freestanding signs and roof signs shall not exceed 40 square feet in area for 1 face and 80 square feet in area for 2 or more faces for each business occupant on a develo', 'Each drive-through sign may be up to 7 feet in height and up to 40 square feet in area.', 'are exempt from the requirements of EC 9.6600 through 9.6680, and are exempt from the requirement to obtain a sign permit if they are located on private property outside of vision clearance areas: *Addresses.* Number and street nam', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14304', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:LA_PINE:GENERAL', 'La Pine city', 'OR', 'CITY_VERIFIED', '50 sq ft', '12 ft', 'Permit required', 'Sign area for all wall signs shall not exceed eight percent of the building elevation area, with a maximum individual sign face area of 50 square feet on primary frontages.', 'The sign shall not exceed 12 feet in height and 32 square feet in area for a single-faced sign and 64 square feet in area for a double-faced si', 'When a sign permit is granted prior to the effective date of the ordinance codified in this article that complies with then exis', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14456', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:LEBANON:GENERAL', 'Lebanon city', 'OR', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'Size (Height and Area): Sign shall not be higher than 8 feet and not exceed more than 32 square feet in total sign area.', 'Height: Except as may be allowed by a Planned Development hearing and approval, the maximum sign height shall not be higher than 10 feet.', '1283 § 56, 1967) --- (Lebanon Supp #2 11-02) Figure 16.18.020-1: Sign Permit Review.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14302', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:MADRAS:GENERAL', 'Madras city', 'OR', 'CITY_VERIFIED', '300 sq ft', '35 ft', 'Permit required', 'nonresidential zones shall meet the following standards: (1) The total area of all signs on the premises may not exceed 300 square feet.', '(5) **Height of Billboards.** No billboard shall exceed 35 feet in height.', 'Applications for a sign permit shall be made in writing upon forms furnished by the City and subject to applicable fees.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14307', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:MEDFORD:GENERAL', 'Medford city', 'OR', 'CITY_VERIFIED', '20 sq ft', '14 ft', 'Permit required', 'g a maximum of 20 square feet, and a maximum of one wall sign measuring a maximum of 20 square feet; or (b) a maximum of two ground signs or two wall signs, each measuring a maximum of 20 square feet.', 'Signs shall be permitted only as follows in the MFR-15, MFR-20 and MFR-30 zones: (1) New Development/Project Sign: One non-illuminated ground sign, not exceeding 50 square feet in area, and 14 feet in height is permitted on the premises of ', 'ained for a continuous period of less than thirty (30) days, except those temporary signs permitted without a sign permit per Section 10.1022(9) that have differing durations.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14306', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:MONMOUTH:GENERAL', 'Monmouth city', 'OR', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', '(iv) The maximum sign area for a banner shall be 32 square feet, except banners spanning City streets.', 'A roof sign must not exceed 25 feet above grade, nor more than three feet above the parapet wall, or the roof line at the wall, whichever is lowe', '(ii) Each banner sign requires an approved sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/MO4542', '14059', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:NEWBERG:GENERAL', 'Newberg city', 'OR', 'CITY_VERIFIED', '10 sq ft', '10 ft', 'Permit required', 'e: if a sign is between the front property line and 10 feet from the property line, then maximum sign size is 10 square feet; if a sign is between 10 feet and 20 feet from the property line, then the maximum sign size is 20 square feet in s', 'Example: if a sign is between the front property line and 10 feet from the property line, then maximum sign size is 10 square feet; if a sign is between 10 feet and 20 feet from the property line, then the maximum sign size is 20 square fee', 'Signs on umbrellas are allowed without a sign permit but are limited to the lowest 12 inches of the umbrella (measured along the umbrella surface from the lowest', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14300', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:PORTLAND:GENERAL', 'Portland city', 'OR', 'CITY_VERIFIED', '40000 sq ft', '50 ft', 'Permit required', 'The maximum amount of permanent signage in the sign district is limited to 40,000 square feet.', 'The height limit for freestanding signs located within 50 feet of a right-of-way is 35-feet.', 'The following signs are not included in this total: (a) Signs that do not require a sign permit;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14305', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:ROSEBURG:GENERAL', 'Roseburg city', 'OR', 'CITY_VERIFIED', '200 sq ft', '20 ft', 'Permit required', '"Billboard" means any sign greater than 200 square feet for one face shall be considered a billboard.', 'This sign cannot exceed 20 feet in height above grade and shall not be internally illuminated.', 'Approval, Denial, Suspension and Revocation of Sign Permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14303', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:SALEM:GENERAL', 'Salem city', 'OR', 'CITY_VERIFIED', '300 sq ft', '35 ft', 'Permit required', 'Maximum display surface of an outdoor advertising sign shall be limited to 300 square feet.', '(2) Maximum height to the top of the permanent portion of an outdoor advertising sign shall not exceed 35 feet above the grade below the outdoor advertising sign;', 'Signs erected pursuant to this section shall not require a sign permit under SRC chapter 900, but shall be removed immediately upon the conclusion of the activity or event, and any', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14301', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:SILVERTON:GENERAL', 'Silverton city', 'OR', 'CITY_VERIFIED', '100 sq ft', '20 ft', 'Permit required', 'The maximum area is 100 square feet for a single-faced sign and 200 square feet for a double-faced sign.', 'The maximum height of such sign shall be 20 feet.', 'All of the information required for a sign permit as identified in SMC § 15.16.030 ; 2.', 'MUNICIPAL_CONDITIONAL', 'https://ecode360.com/SI4642', '14060', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:ST_HELENS:GENERAL', 'St. Helens city', 'OR', 'CITY_VERIFIED', '199 sq ft', '24 ft', 'Permit required', 'However, if the building elevation area on a frontage exceeds 5,000 square feet, the maximum individual sign area may increase to 199 square feet.', '(c) Pole signs permitted in the commercial/industrial sign district shall not exceed 24 feet in height, except such signs located along Milton Way between Port Avenue and Milton Creek shall not exceed 4', 's rights-of-way shall obtain all permits and approvals as required prior to submittal of an application for a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14454', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:THE_DALLES:GENERAL', 'The Dalles city', 'OR', 'CITY_VERIFIED', '32 sq ft', '8 ft', 'Permit required', 'A secondary sign if the building is set back at least 20 feet from the property line, a maximum 32 square feet of sign area not to exceed 8 feet in height above street grade.', 'A secondary sign if the building is set back at least 20 feet from the property line, a maximum 32 square feet of sign area not to exceed 8 feet in height above street grade.', 'Sign Permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14455', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:OR:CITY:WEST_LINN:GENERAL', 'West Linn city', 'OR', 'CITY_VERIFIED', '210 sq ft', '20 ft', 'Permit required', 'Freeway-oriented signs shall have a maximum total sign area of 210 square feet and a maximum height of 20 feet above the grade of the nearest lane or I-205 or 60 feet, whichever is less.', 'Freeway-oriented signs shall have a maximum total sign area of 210 square feet and a maximum height of 20 feet above the grade of the nearest lane or I-205 or 60 feet, whichever is less.', 'An application for a permanent sign permit shall be initiated by the property owner or the owner’s authorized agent.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14457', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:BRADFORD:GENERAL', 'Bradford city', 'PA', 'CITY_VERIFIED', '24 sq ft', '30 ft', 'Permit required', 'g use or a nonresidential use authorized as a use by special exception, provided the height of the sign shall not exceed six feet and the surface area of the sign shall not exceed 24 square feet in area.', '(2) Neither dimension of the billboard''s sign face shall exceed 24 feet in total height or 30 feet in total length, provided the total allowable gross surface area for the sign face is not exceeded.', 'All ground signs for which a permit is required under this chapter shall have a surface or facing of incombustible material;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14314', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:EASTON:GENERAL', 'Easton city', 'PA', 'CITY_VERIFIED', '12 sq ft', '200 ft', 'Permit required', 'Each large temporary freestanding, or wall sign shall have a maximum area of 12 square feet.', 'One large temporary sign is permitted per residential property so long as the property is greater than two acres in size and has at least 200 feet of street frontage.', '(3) Establishing a process for the review and approval of sign permit applications.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14317', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:GETTYSBURG:GENERAL', 'Gettysburg borough', 'PA', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', 'The sign area of a portable sign shall not exceed 12 square feet.', 'The following regulations apply to pole signs: (1) The height of a pole sign shall not exceed 12 feet.', 'n has been reviewed by the Historic Architectural Review Board, a certificate of appropriateness issued and a sign permit granted, except that the Code Enforcement Officer may issue permits for minor sign changes as defined in § 11', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14310', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:GREENVILLE:GENERAL', 'Greenville borough', 'PA', 'CITY_VERIFIED', '50 sq ft', '15 ft', 'Permit required', 'The maximum combined sign area for freestanding signs per 200 feet of property frontage under the § 436-83 same property ownership shall be 50 square feet.', 'The maximum permitted wall sign area shall be computed as follows: (1) The maximum allowable sign area for a one-story building not exceeding 15 feet in height shall be 15% of the building elevation.', 'Such replacement shall not require a new sign permit or fee provided a sign permit was obtained and a fee paid for the existing sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14316', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:INDIANA:GENERAL', 'Indiana borough', 'PA', 'CITY_VERIFIED', '16 sq ft', '10 ft', 'Permit required', 'gn, drive or event of a civic, philanthropic, educational or religious organization, provided such sign shall not exceed 16 square feet in area and shall be removed immediately upon the completion of the campaign, drive or event.', 'Illumination of the sign face shall not exceed 10 luxes (1 footcandle) measured at a distance of 10 feet from the sign.', 'Sign permit application..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14315', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:LOCK_HAVEN:GENERAL', 'Lock Haven city', 'PA', 'CITY_VERIFIED', '12 sq ft', '46 ft', 'Permit required', 'Signs placed on premises where construction, repair, or renovation is in progress which shall not exceed 12 square feet in sign area.', '120); provided that the maximum permitted sign area of any wall sign or the total of all signs on a free standing structure shall not exceed 672 square feet with no single dimension exceeding 46 feet, with the minimum distance between signs', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14458', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:MEADVILLE:GENERAL', 'Meadville city', 'PA', 'CITY_VERIFIED', '10 sq ft', '10 ft', 'Permit required', 'Electronic Signs of greater than 10 square feet shall be measured at a distance of 39 feet.', 'ture, shall conform to the size requirements for the SIGNS § 1309.07 district in which it is located, and the height of the sign, including support structure, may not exceed 10 feet.', '(A) The following signs shall be permitted in all districts, and no permit shall be required to erect such signs: (1) Directory signs listing all the occupants of a multi-tenant or multi-family building', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14312', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:MONACA:GENERAL', 'Monaca borough', 'PA', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', 'The real estate management sign shall not exceed 12 square feet in surface area.', '(b) The maximum height of the monument sign shall not exceed 20 feet.', 'ss agreement, as provided by the Borough, shall be executed and filed with the Borough prior to issuance of a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14309', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:NEW_CASTLE:GENERAL', 'New Castle city', 'PA', 'CITY_VERIFIED', '12 sq ft', '24 ft', 'Permit required', 'Temporary signs on private property shall not exceed an area of 12 square feet, shall not exceed six feet in height, shall be located at least three feet from the property line, and shall', 'Maximum sign height is 24 feet, and minimum setback is five feet;', '| S | S | S | S | S | S | S | S | S | Window6 | N | S | S | S | S | S | S | S | S | KEY: P = Allowed Without Sign Permit S = Allowed only with Sign Permit N = Not Allowed NOTES: 1.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14460', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:PHILADELPHIA:GENERAL', 'Philadelphia city', 'PA', 'CITY_VERIFIED', '100 sq ft', '55 ft', 'Permit required', 'For example, if a maximum sign area of 100 sq. ft. applies to wall signs and awning/canopy signs, then the total sign area of all wall signs and awning/canopy s', '(c) The height of the sign from ground grade to the top of the sign shall not exceed 55 ft.; nor shall the bottom of the sign face be more than 25 ft.', 'that a minimum of six million dollars ($6,000,000) will be invested within eighteen months of issuance of the sign permit;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14322', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:PITTSTON:GENERAL', 'Pittston city', 'PA', 'CITY_VERIFIED', '10 sq ft', '12 ft', 'Permit required', 'Sign face area shall not exceed 10 square feet per sign face.', '(4) Freestanding/pylon/ground signs shall not exceed 50 square feet in area or 12 feet in height, unless a sign area bonus is achieved in accordance with Subsection H(5).', 'w sandwich board sign shall not be permitted for the business for a minimum of 12 months from the date of the sign permit revocation.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14313', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:PUNXSUTAWNEY:GENERAL', 'Punxsutawney borough', 'PA', 'CITY_VERIFIED', '12 sq ft', '10 ft', 'Permit required', '(2) Signs in TND Districts, for uses approved in § 235-13A and B, shall not exceed 12 square feet.', '(5) Overhead signs shall be at least 10 feet high, measured from the ground or pavement to the bottommost part of the sign.', '(6) No permit shall be required for the erection, alteration or maintenance of any signs as permitted in Subsection B, Signs in residence dis', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14311', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:READING:GENERAL', 'Reading city', 'PA', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', 'A projecting sign with a maximum sign area of 12 square feet on each of two sides may be used in place of a freestanding sign.', 'EAVELINE — See "roof line." FREESTANDING SIGN — A permanent sign which is supported by one or more columns, uprights or braces in or upon the ground and not attached to any building, and that does not exceed a total of 20 feet in height abo', 'A zoning sign permit shall be required for any sign with a sign area of more than two square feet, except such limit shall be 10 s', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14318', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:RIVERSIDE:GENERAL', 'Riverside borough', 'PA', 'CITY_VERIFIED', '50 sq ft', '12 ft', 'Permit required', 'f-premises sign shall be separated by a minimum of 500 feet from any other off-premises sign with a sign area greater than 50 square feet, including signs on either side of a street and including existing signs in other municipalities.', 'A freestanding sign may be attached to a decorative masonry or stone wall, with a maximum height of six feet and a maximum length of 12 feet, without being regulated by the wall setback regulations of this chapter and with the wall itself n', 'A zoning permit shall be required for all signs except for signs meeting the requirements of § 285-51 and nonilluminated window signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14321', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:STATE_COLLEGE:GENERAL', 'State College borough', 'PA', 'CITY_VERIFIED', '15 sq ft', '10 ft', 'Permit required', 'Signs or emblems of religious, civil, philanthropic, historical, or educational organizations that do not to exceed 15 square feet in area per side.', '(2) Monument Signs: (a) Shall not exceed 10 feet in height measured from grade beneath the center of the sign to the top of the sign face, supporting structure, or ligh', 'The following signs shall be allowed without a sign permit and shall not be included in the determination of the type, number, or area of permanent signs allowed by thi', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14459', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:TIONESTA:GENERAL', 'Tionesta borough', 'PA', 'CITY_VERIFIED', '4 sq ft', '14 ft', 'Permit required', 'or premises, signs controlling fishing or hunting on the premises, provided that the area of such sign shall not exceed 4 square feet.', 'The height of free-standing signs from curb level to the top of the sign shall not exceed 14 feet.', 'No permit shall be required to erect such signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14308', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:WELLSBORO:GENERAL', 'Wellsboro borough', 'PA', 'CITY_VERIFIED', '120 sq ft', '30 ft', 'Permit required', '(1) The maximum sign area regardless of the number of businesses listed on the sign shall be 120 square feet for the CB/HC/CM Districts and 16 square feet for all other districts.', 'Free standing signs shall not exceed 30 feet in height or 100 square feet in area for each face and may be internally lighted.', 'A sign permit shall be obtained from the Zoning Officer before any sign is erected, displayed or structurally altered so as', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14319', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:PA:CITY:WILLIAMSPORT:GENERAL', 'Williamsport city', 'PA', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'No business shall be limited to less than 32 square feet of total sign area, nor exceed more than 300 square feet of sign area;', 'Signs shall not exceed 20 feet in height when erected within ten feet of the right-of-way line of a street, road or highway adjoining the premises.', '(j) A permit shall be required for the erection or structural alteration of billboards or advertising signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14320', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SC:CITY:CHARLESTON:GENERAL', 'Charleston city', 'SC', 'CITY_VERIFIED', 'Facade sign faces shall not occupy more than 10% per facade of the building (general commercial districts HI, LI, GB, LB', '12 ft for developments with 3 or fewer business units; 14 ft for larger developments', 'Permit required', 'Sign faces shall not occupy more than ten (10) percent per façade of the building.', 'No sign shall exceed twelve (12) feet in height.', 'No signs which are visible from a public street or way, except signs exempted by Sections 54-405 and 54-411 shall be erected, altered, moved, repaired or replaced within the city until a zoning permit has been granted by the zoning administrator and a building permit has been iss', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/sc/charleston/codes/zoning?nodeId=ART4SIRE', '14086', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SC:CITY:FOUNTAIN_INN:GENERAL', 'Fountain Inn city', 'SC', 'CITY_VERIFIED', '40% of facade', '7 ft', 'Permit required', 'Facade mounted signs shall not exceed 10% of the area of the facade upon which they are placed, with the maximum size of any 1 sign limited to 40 square feet.', 'ing, suspended, or projecting signs are permitted in the CBD and shall clear public sidewalks by no less than 7 feet in height and project no more than 36 inches from the building face.', 'If the correction is not made with 30 days, the Zoning Administrator may revoke the sign permit, thus placing the sign owner in violation of the ordinance and liable for a fines or removal of the sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14461', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SC:CITY:GREENVILLE:GENERAL', 'Greenville city', 'SC', 'CITY_VERIFIED', '48 sq ft', '8 ft', 'Permit required', 'Maximum sign area shall be 48 square feet.', 'Maximum sign height shall be 8 feet.', 'isplayed, structurally altered, or otherwise changed without the sign installer/owner having first obtained a sign permit from the administrator pursuant to this section and the standards of section 19-6.6, sign regulations.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14325', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SC:CITY:GREER:GENERAL', 'Greer city', 'SC', 'CITY_VERIFIED', '40 sq ft', '35 ft', 'Permit required', 'Facade mounted signs shall not exceed ten (10) percent of the area of the facade upon which they are placed, with the maximum size of any one sign limited to 40 square feet.', 'The height of an outdoor advertising sign shall not exceed 35 feet, measured from the elevation of the centerline of the Interstate at a point perpendicular to the Interstate a', 'Any sign erected or displayed in the City of Greer after March 31, 1995, for which a sign permit is required, and said permit has not been issued.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14323', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SC:CITY:SANTEE:GENERAL', 'Santee town', 'SC', 'CITY_VERIFIED', '120 sq ft', '50 ft', 'Permit required', 'ch street on which there is frontage and shall provide for shared or common usage of such signs; however, the maximum sign area may be increased by ten percent for each additional business, not to exceed 120 square feet.', 'however, high-rise signs in excess of 50 feet in height and in existence at the time of adoption of the ordinance from which this chapter is derived, may r', 'Where a sign permit is required by this chapter, the permit application shall be accompanied by the following: (1) Identification', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14324', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SD:CITY:HOT_SPRINGS:GENERAL', 'Hot Springs city', 'SD', 'CITY_VERIFIED', '20 sq ft', '30 ft', 'Permit required', 'ess signs in Highway Service and Industrial Districts advertising the business on that specific site shall be limited to: (a) Pole signs, not to exceed 20 square feet of aggregate sign area, provided that pole signs do not exceed 30 feet in', 'business on that specific site shall be limited to: (a) Pole signs, not to exceed 20 square feet of aggregate sign area, provided that pole signs do not exceed 30 feet in height.', 'd) Temporary on-premises business signs may be placed in lieu of a permanent on-premises sign provided that a sign permit for a permanent on-premises sign has been applied for and the placement of the temporary on-premises sign com', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14463', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SD:CITY:HURON:GENERAL', 'Huron city', 'SD', 'CITY_VERIFIED', '250 sq ft', '25 ft', 'Permit required', 'l sign shall exceed 250 square feet in area, nor shall two or more smaller business signs cause sign surfaces greater than 250 square feet.', '(a) Sign area exception: The maximum size of a roof-mounted inflatable will be 25 feet wide by 30 feet high.', '23.40.070 Sign permit application..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14326', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:SD:CITY:SIOUX_FALLS:GENERAL', 'Sioux Falls city', 'SD', 'CITY_VERIFIED', '50 sq ft', '30 ft', 'Permit required', 'Wall sign area not to exceed total sign area of 50 square feet per frontage.', '(2) Freestanding signs having a total sign area not to exceed one square foot for each linear foot of road frontage or 200 square feet, whichever is less; and (3) The maximum sign height shall be 30 feet.', '§ 41.010 SIGN PERMIT FEES..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14462', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:CARYVILLE:GENERAL', 'Caryville town', 'TN', 'CITY_VERIFIED', '150 sq ft', '20 ft', 'Permit required', '408.321.5 Roof signs: shall not extend above roof peak and shall not exceed 150 square feet in area nor 20 feet in height..', '408.321.5 Roof signs: shall not extend above roof peak and shall not exceed 150 square feet in area nor 20 feet in height..', '**408.7** *Fees*: A $25.00 application fee is required for all applicants requesting a sign permit and shall be submitted to the city with the accompanying application.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14327', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:CLEVELAND:GENERAL', 'Cleveland city', 'TN', 'CITY_VERIFIED', '32 sq ft', '60 ft', 'Permit required', '(1) No portable sign of any type shall have a sign display area greater than 32 square feet.', 'ion allowing an additional interstate-oriented sign shall not apply if any other sign on the property exceeds 60 feet in height.', 'Any sign requiring a building permit shall also require a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14329', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:KNOXVILLE:GENERAL', 'Knoxville city', 'TN', 'CITY_VERIFIED', '12 sq ft', '25 ft', 'Permit required', 'Such signs are limited to two non-illuminated signs on the parcel or lot, and each individual sign cannot exceed 12 square feet in sign area and eight feet in height.', 'Such signs must be less than five feet in height, two feet in width, have a sign area less than six square feet, and may be placed no closer than 25 feet from any other sidewalk sign.', 'Sign Types The following signs are allowed in all CU- districts following the issuance of a sign permit under Article V, Section 10 "Signs, Billboards, and Other Advertising Structures." Standards for each sign ty', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14330', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:MEMPHIS:GENERAL', 'Memphis city', 'TN', 'CITY_VERIFIED', 'No more than 40 percent of the signable area of the building; one wall sign per public right-of-way frontage', 'Pole signs no taller than 20 feet; monument signs no taller than 6 feet', 'Permit required', 'The size of an individual wall sign will be no more than 40 percent of the signable area of any building.', 'Pole signs shall be no taller than 20 feet and shall be no closer than 300 feet from any other pole sign.', 'No sign shall be erected, altered or relocated within the central business improvement district without a permit, except as provided herein.', 'MUNICIPAL_CONDITIONAL', 'https://openlegalcodes.org/tn/memphis/title-12/chapter-12-36/section-sec.-12-36-1', '14087', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:MOUNT_PLEASANT:GENERAL', 'Mount Pleasant city', 'TN', 'CITY_VERIFIED', '16 sq ft', '25 ft', 'Permit required', 'Such sign may not exceed 16 square feet in area and six feet in height.', 'A projecting sign shall be at least ten feet above any sidewalk, parking lot, driveway or other vehicular or pedestrian way and shall not exceed 25 feet in height.', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14464', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TN:CITY:MURFREESBORO:GENERAL', 'Murfreesboro city', 'TN', 'CITY_VERIFIED', '60 sq ft', '200 ft', 'Permit required', 'A governmental sign shall not exceed 60 square feet, unless it is a traffic control sign.', 'in height if the sign is within 200 ft. of a residential zone.', 'that is painted on or etched into the inside or outside of a window, or a window sign installed pursuant to a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14328', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:AMARILLO:GENERAL', 'Amarillo city', 'TX', 'CITY_VERIFIED', 'GR district and less restrictive: 3 sq ft per linear foot of building frontage; wall sign may not exceed 75% of the leng', 'GR district and less restrictive: 38 feet on an arterial street; 20 feet on a non-arterial street', 'Permit required', 'Wall signs may not exceed the total of three (3) square feet per linear foot of the building frontage on which the sign is affixed. A Wall sign shall not be greater than seventy-five (75) percent of the length of building frontage or tenant space on which the sign is affixed.', 'The maximum height for a Freestanding sign may not exceed:', 'Except as otherwise provided in this chapter, no Sign shall hereafter be erected, constructed, reconstructed, installed, painted or replaced until a permit for such Sign has been issued by the Building Official.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/tx/amarillo/codes/code_of_ordinances?nodeId=CO_TITIVBUCODEZO_CH4-2SI', '14088', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:ANDREWS:GENERAL', 'Andrews city', 'TX', 'CITY_VERIFIED', '200 sq ft', '20 ft', 'Permit required', 'The maximum size of each sign shall be one square foot per one linear foot of property frontage, up to a maximum of 200 square feet, except all parcels shall be permitted a sign having 60 square feet of area regardless of length of street f', 'No attached sign may be mounted in a manner that results in the lowest portion of the sign being less than eight feet or greater than 20 feet above the sidewalk surface.', 'Licensed electricians are required to pull all electrical permits associated with the sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14336', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:BROWNWOOD:GENERAL', 'Brownwood city', 'TX', 'CITY_VERIFIED', '64 sq ft', '35 ft', 'Permit required', 'Such signs shall not exceed 64 square feet.', 'The maximum height of billboards shall not exceed 35 feet unless the billboard is located along an interstate highway or state highway, whereupon the maximum height sh', 'Every outdoor advertising display sign erected, constructed or maintained, for which a permit is required, shall be plainly marked with the name of the person erecting and maintaining such sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14341', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:BURLESON:GENERAL', 'Burleson city', 'TX', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', '(1) Maximum 300 square feet for single tenant sign constructed along IH 35, Chisholm Trail Parkway, SH 174 or FM 731.', 'e Sign Corridor — Maximum 25 feet; except for multi-tenant buildings in which case an additional 18 inches of sign height may be granted for each business but in no event may exceed a maximum sign height of 30 feet.', '(c) Sign permit applications shall contain or be submitted with the following: (1) A completed application form;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14350', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:CORSICANA:GENERAL', 'Corsicana city', 'TX', 'CITY_VERIFIED', '16 sq ft', '100 ft', 'Permit required', '(2) Off Site-An institution shall have no more than two off-site signs, limited to 16 square feet each.', '(Ordinance 2160 adopted 5/17/97) (e) No sign shall exceed 30 feet (30'') overall height, except Interstate 45 signs can reach a maximum height of 100 feet (100'').', '(b) Every sign in the City, regardless of whether any permit is required for such sign, shall be maintained in a safe, presentable and sound structural and operational condition at a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14335', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:CUERO:GENERAL', 'Cuero city', 'TX', 'CITY_VERIFIED', '60000 sq ft', '8 ft', 'Permit required', 'Buildings with a combined square footage greater than 60,000 square feet: 80 square feet in sign area per sign face and not to exceed 10 feet in height.', 'Buildings with combined square footage 15,000 square feet to less than 60,000 square feet: 64 square feet in sign area per sign face and not to exceed 8 feet in height.', 'erally.** Permanent signs located within the nonresidential and mixed-use districts require the approval of a sign permit as set out in Section 14.304D., Sign Permits, and shall comply with the standards of this Section.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14331', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:DENTON:GENERAL', 'Denton city', 'TX', 'CITY_VERIFIED', 'In nonresidential districts, ground sign max effective area based on street frontage: 250 sq ft (IH-35), 150 sq ft (Loop', 'In nonresidential districts, ground sign max height based on street frontage: 40 ft (IH-35), 30 ft (Loop 288), 20 ft (ot', 'Permit required', 'Ground signs shall have a maximum effective area and maximum height based on the street frontage of the property where located, as follows:', 'Ground signs shall have a maximum effective area and maximum height based on the street frontage of the property where located, as follows:', 'It shall be unlawful for any person to place, locate, relocate, erect, construct, reconstruct, replace, renovate, repair, or alter any part of a sign, including the face or supporting structure or other integral part, or to thereafter make use of a sign for which a permit is requ', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/tx/denton/codes/code_of_ordinances?nodeId=SPBLADECO_CH33SIADDE', '14089', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:EL_PASO:GENERAL', 'El Paso city', 'TX', 'CITY_VERIFIED', '48 sq ft', '8 ft', 'Permit required', 'SIGN FREQUENCY One sign with a maximum of four faces per building LOCATION RESTRICTIONS Permitted within landscaped areas only DIMENSIONAL STANDARDS Sign Area: No more than 48 square feet @ Height: 6 feet maximum @ OTHER RESTRICTIONS The ar', '| SIGN FREQUENCY One sign with a maximum of two faces per storefront LOCATION RESTRICTIONS Minimum sidewalk clearance of 8 feet ⊗ / 16 feet over driveways Signs with vertically oriented copy shall not project more than 5 feet from buildi', 'Allowing a person other than the licensee who obtained the sign permit, or an employee acting under the direct supervision of that person, to perform work for which that permit is', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14466', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:ELGIN:GENERAL', 'Elgin city', 'TX', 'CITY_VERIFIED', '100 sq ft', '20 ft', 'Permit required', 'foot of sign area per three linear feet of lot frontage on which the sign or signs are to be erected, up to a maximum of 100 square feet.', 'The top of the pole sign shall not exceed 20 feet in height.', 'A temporary sign permit expires 21 days after issuance.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14342', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:FATE:GENERAL', 'Fate city', 'TX', 'CITY_VERIFIED', '50 sq ft', '10 ft', 'Permit required', '*Size.* Maximum 50 square feet sign face area.', 'Sign height shall be measured from the highest grade within 10 feet of the sign to the highest element of the sign.', 'Neon lighting may only be approved by Special Sign Permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14353', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:FORT_WORTH:GENERAL', 'Fort Worth city', 'TX', 'CITY_VERIFIED', '10% facade; cap 500 sq ft', 'Roof: max 4 ft above roof', '$33 + area/height/electrical', 'E–K districts; >15 ft: 1.5 sq ft/ft; 1,340 sq ft tenant cap', 'No single wall height; check frontage, 3 ft projection', 'Separate permit per sign; total needs dimensions & amps', 'MUNICIPAL_CONDITIONAL', null, '11455', '2026-11-30 06:32:26.078+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:FREDERICKSBURG:GENERAL', 'Fredericksburg city', 'TX', 'CITY_VERIFIED', '64 sq ft', '25 ft', 'Permit required', 'The maximum sign area of the combination of subsections (2)a, c, and d of this section for any property in this district shall not exceed 64 square feet.', 'A wall sign shall not project above the building roof line to which it is attached and shall not exceed 25 feet in height.', 'this section shall be required to meet any applicable standards as listed in this section and a construction permit shall be required prior to the erection of any signs described in this section: (1) The following signs shall be permitted i', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14357', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:FRISCO:GENERAL', 'Frisco city', 'TX', 'CITY_VERIFIED', '60 sq ft', '10 ft', 'Permit required', '§ 70-16 (C) **Manner.** The maximum area of a projecting sign is 60 square feet.', 'Panel signs 60 square feet and 10 feet in height may be located in the public right-of-way through the approval of a sign coordination plan.', '(2) It shall be unlawful for any person receiving such written notification or having an expired sign permit to fail to comply with the direction of the notification issued under subsection (1).', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14343', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:GIDDINGS:GENERAL', 'Giddings city', 'TX', 'CITY_VERIFIED', '48 sq ft', '30 ft', 'Permit required', '(ii) The maximum total sign area per sign shall not exceed 48 square feet including all framework.', '(ii) A wall sign shall not project above the building roofline to which it is attached and shall not exceed 30 feet in height.', 'this section shall be required to meet any applicable standards as listed in this section and a construction permit shall be required prior to the erection of any signs described in this section: (A) Residential subdivisions are allowed one', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14359', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:GRAPEVINE:GENERAL', 'Grapevine city', 'TX', 'CITY_VERIFIED', '64 sq ft', '15 ft', 'Permit required', '(2) Maximum area: The maximum gross surface of the sign cabinet shall be 64 square feet for signs placed on state highways and 32 square feet for signs placed on property fronting streets designate', 'Maximum height: (a) Development signs: 15 feet.', '(3) The sign permit shall be valid for a period of not more than one year or when the structure becomes one hundred (100) percent', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14355', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:GREENVILLE:GENERAL', 'Greenville city', 'TX', 'CITY_VERIFIED', '72 sq ft', '40 ft', 'Permit required', 'In Residential zoning districts, attached institutional signs shall § 5-4 not exceed 72 square feet, and signs not attached to the building shall be constructed as monument signs.', 'Billboard signs shall not exceed six hundred seventy-two (672) square feet in area, and shall not exceed 40 feet in height.', 'ificate of Design Compliance from the Main Street Advisory Board shall be required prior to the issuance of a sign permit;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14354', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:HAMILTON:GENERAL', 'Hamilton city', 'TX', 'CITY_VERIFIED', '120 sq ft', '25 ft', 'Permit required', 'The maximum sign area of the combination of wall and ground signs for a property in this district shall not exceed 120 square feet, provided that such shall not be prorated based on the number of actual feet of business frontage, nor shall', 'A wall sign shall not project above the building roof line to which it is attached and shall not exceed 25 feet in height.', 'listed in this section shall be required to meet any applicable standards as listed herein and a construction permit shall be required prior to the erection of any signs described in this section.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14360', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:HEREFORD:GENERAL', 'Hereford city', 'TX', 'CITY_VERIFIED', '64 sq ft', '8 ft', 'Permit required', 'ns shall be allowed at each main entrance to the subdivision, provided that the sign area of any one sign may not exceed 64 square feet and the total sign area may not exceed 100 square feet.', 'The maximum height for a freestanding sign may not exceed 8 feet; no sign may be placed on a berm or other structure so as to artificially increase the height.', 'Sign permit required; appeal..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14349', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:KERRVILLE:GENERAL', 'Kerrville city', 'TX', 'CITY_VERIFIED', '200 sq ft', '40 ft', 'Permit required', 'Shall not exceed 200 square feet in area for one sign, of which a maximum of 32 square feet of the total allowed sign area may be an electroni', 'Shall not exceed 40 feet in height for the larger sign and 30 feet for the smaller one, if any; 3.', 'The following signs do not require a sign permit from the city;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14337', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:KINGSVILLE:GENERAL', 'Kingsville city', 'TX', 'CITY_VERIFIED', '200 sq ft', '20 ft', 'Permit required', 'The maximum size of any freestanding owner identification sign shall be 200 square feet.', '(B) Flat wall signs shall have a total sign area limited to 10% of the facade on which the sign(s) is/are located computed against the first 20 feet in building height.', 'No sign shall be permitted on or to project into the public right of way except in the Central Business District(C-3) zoning district upon receipt of a special use permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14332', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:KYLE:GENERAL', 'Kyle city', 'TX', 'CITY_VERIFIED', '35 sq ft', '35 ft', 'Permit required', '(c) Wall signs are permitted at a size to be calculated as 0.5 square feet per linear foot of frontage, not to exceed a total of 35 square feet.', '(2) The maximum area of a pylon sign is 160 square feet; maximum allowable height is 35 feet.', 'inesses eligible for signage described in this section 29-17(c), requests for such signage not only require a sign permit, but must also be approved by the city council as to the sign''s compatibility with the aesthetic standards of', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14333', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LA_VERNIA:GENERAL', 'La Vernia city', 'TX', 'CITY_VERIFIED', '75 sq ft', '25 ft', 'Permit required', 'Industrial parks are permitted to display a monument sign not to exceed 150 square feet or a pole/pylon sign not to exceed 25 feet in height having a minimum ground clearance of six feet with the primary complex or anchor tenant identificat', 'Industrial parks are permitted to display a monument sign not to exceed 150 square feet or a pole/pylon sign not to exceed 25 feet in height having a minimum ground clearance of six feet with the primary complex or anchor tenant identificat', 'vided in this chapter, no person may construct, place, install or relocate any sign without first obtaining a sign permit from the city.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14467', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LEANDER:GENERAL', 'Leander city', 'TX', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', '(i) The maximum sign area is 12 square feet.', 'For all signs between six and 12 feet in height, a two-foot-high base shall be required and must be constructed of stone, stucco, brick or other material app', 'The following signs shall be exempt from obtaining a sign permit provided that standards of this article shall be met: (1) Any public notice, or warning required by a valid a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14344', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LINDALE:GENERAL', 'Lindale city', 'TX', 'CITY_VERIFIED', '80 sq ft', '20 ft', 'Permit required', '(2) The maximum area of a monument sign under this division shall be 160 square feet per sign, with a maximum area per sign face of 80 square feet.', 'The maximum height of the sign face of a freestanding pole sign under this subsection shall be 20 feet, excluding the pole.', 'SIGN PERMIT AND MAINTENANCE § 155.35 SIGN PERMIT REQUIRED..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14345', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LITTLE_ELM:GENERAL', 'Little Elm city', 'TX', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', 'The maximum sign area is 12 square feet.', '- A property over 20 acres may have a sign with a maximum square footage of 96 square feet and 12 feet in height.', 'A sign permit shall expire and become void unless a request for final inspection of the sign is made no later than 60 days', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14471', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LOCKHART:GENERAL', 'Lockhart city', 'TX', 'CITY_VERIFIED', '64 sq ft', '20 ft', 'Permit required', '(e) *Development entrance signs.* A maximum of two attached or low-profile freestanding signs not exceeding a total of 64 square feet aggregate sign area, and limited to the name, address and leasing or sales information, may be displayed a', 'A medium-profile sign is greater than six feet in height, but shall not be more than 20 feet in height, as defined in section 46-9.', 'not more than a total area of six square feet on the property where the sale is conducted without obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14351', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:LUMBERTON:GENERAL', 'Lumberton city', 'TX', 'CITY_VERIFIED', '672 sq ft', '35 ft', 'Permit required', 'Maximum per side for a double-faced billboard is 672 square feet.', 'Billboard signs may not exceed 25 feet in height or 60 feet in width with a maximum sign and frame height of 35 feet above the grade of the roadway.', 'son to erect, construct, install, place, relocate or maintain or alter, within the city, any sign for which a sign permit is required without first obtaining a sign permit and paying the necessary fees.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14334', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:MADISONVILLE:GENERAL', 'Madisonville city', 'TX', 'CITY_VERIFIED', '100 sq ft', '24 ft', 'Permit required', 'signs are limited in area to one square foot of sign for each two feet of frontage on public streets, with a maximum of 100 square feet of area for any sign related to one business entity.', '(6) Ground signs are limited in height to 24 feet except along four-lane divided, limited access highways where the limit is 48 feet in height.', 'No separate sign permit will be required for garage or yard sales permitted as provided in this article, but each sign must have a na', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14348', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:MANOR:GENERAL', 'Manor city', 'TX', 'CITY_VERIFIED', '672 sq ft', '40 ft', 'Permit required', '(1) Signs in existence prior to September 20, 2017 shall not exceed 40 feet in height and shall not have a face area, or gross surface area greater than 672 square feet;', '(1) Signs in existence prior to September 20, 2017 shall not exceed 40 feet in height and shall not have a face area, or gross surface area greater than 672 square feet;', 'property as the freestanding high profile sign is required to be issued prior to a freestanding high profile sign permit being issued.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14338', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:MIDLAND:GENERAL', 'Midland city', 'TX', 'CITY_VERIFIED', '672 sq ft', '30 ft', 'Permit required', '(D) **Maximum sign area.** The sign area of the sign faces of a billboard collectively shall not exceed a total of 672 square feet.', 'All monument signs and freestanding pole signs that exceed 30 feet in height shall have the foundation plan prepared by a professional engineer.', '(a) In the AE-MF-2 Districts a sign permit may be issued for property occupied by a conforming, non-residential use in accordance with the following: i.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14340', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:MINERAL_WELLS:GENERAL', 'Mineral Wells city', 'TX', 'CITY_VERIFIED', '75 sq ft', '36 ft', 'Permit required', '(4) Each sign shall not exceed an area of 75 square feet on each side nor shall they exceed ten feet in height.', '(3) The sign shall not exceed an effective area greater than 36 feet.', '(1) An application, sign permit, and fee is required for this sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14470', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:MOUNT_PLEASANT:GENERAL', 'Mount Pleasant city', 'TX', 'CITY_VERIFIED', '300 sq ft', '50 ft', 'Permit required', 'The total surface area of such signs shall not exceed 300 square feet in area.', '(6) In shopping centers or malls containing ten acres or more, detached signs may be erected up to a maximum height of 75 feet; provided that such detached signs erected at a height greater than 50 feet must be set back from all property li', '0 square feet in area must be installed or erected by a licensed and bonded sign contractor after obtaining a sign permit from the Chief Building Official.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14469', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:NAVASOTA:GENERAL', 'Navasota city', 'TX', 'CITY_VERIFIED', '150 sq ft', '6 ft', 'Permit required', '(iv) Sign area maximum 150 sq. ft. (v) Only 1 sign per lot or parcel of land.', '- max height 6 ft. (iv) Less than 12" clearance between sign and ground.', '(a) **Restrictions.** No sign shall be rebuilt, enlarged, extended, altered, replaced, or relocated, except on the issuance of a permit by the city manager or his designee.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14347', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:NEW_BRAUNFELS:GENERAL', 'New Braunfels city', 'TX', 'CITY_VERIFIED', '100 sq ft', '12 ft', 'Permit required', 'The cumulative square footage of allowed signs may be distributed between the maximum number of allowed signs with no one sign exceeding 100 square feet in size.', '(2) The maximum height of the sign shall be 12 feet as measured from the ground.', 'The signs listed below may be erected without a sign permit provided that standards of this section are met.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14465', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:PHARR:GENERAL', 'Pharr city', 'TX', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', '(2) Temporary development signs: One development sign for each street frontage of a development site not to exceed 32 square feet in sign area in residential zones or 450 square feet in sign area in all other zones.', '(c) No sign shall exceed 30 feet in height, except as listed in this section.', 'No permit is required if the sign has an area of 32 square feet or less.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14356', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:SAN_SABA:GENERAL', 'San Saba city', 'TX', 'CITY_VERIFIED', '300 sq ft', '35 ft', 'Permit required', 'l monument signs in an integrated business development shall not exceed one square foot of sign area for each 300 square feet of gross usable area or square footage of the building up to a maximum sign area of 300 square feet;', 'The height including any part of the sign or structure shall not exceed 35 feet in height above the highest finished grade at the front property line.', 'is article, to erect, place, rebuild, reconstruct, or move any sign within the city without first obtaining a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14468', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:SEALY:GENERAL', 'Sealy city', 'TX', 'CITY_VERIFIED', '40 sq ft', '15 ft', 'Permit required', '(2) The maximum size of the sign, including any logo, shall be 40 square feet in Sign District C, 70 square feet in Sign District B and 100 square feet in Sign District A.', 'Limit of one sign with a maximum height of 15 feet and maximum area of 60 square feet, with no optional add-in height or area allowed.', '(26) On-site real estate "for sale" signs not exceeding eight square feet; provided that a permit is required for a model home sign and future development signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14339', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:VICTORIA:GENERAL', 'Victoria city', 'TX', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', '(a) On-Premise Signs: The permit fee to construct, install or erect any sign greater than 32 square feet, other than an off-premise sign (billboard), or to alter the shape or size of any supporting element of any s', 'Billboard plans showing design of sign, height, foundation, elevation view, square footage, and engineer seal if over 25 feet tall; d.', 'Sign Permit Required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14346', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:WACO:GENERAL', 'Waco city', 'TX', 'CITY_VERIFIED', '60 sq ft', '150 ft', 'Permit required', 'eet in area; provided that if a second on-premises sign may be erected under subsection (d)(1), such sign may not exceed 60 square feet.', '(b) The area of the sign shall be a maximum of 24 square feet for lots with up to 150 feet of frontage on a public street and 48 square feet for lots having more than 150 feet of frontage.', '(iii) A written sign permit for temporary use shall be obtained from the building official.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14358', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:TX:CITY:WEATHERFORD:GENERAL', 'Weatherford city', 'TX', 'CITY_VERIFIED', '12 sq ft', '12 ft', 'Permit required', 'A canopy or marquee sign shall not exceed 12 square feet in sign area.', 'Monument signs are limited to 12 feet in height and 15 feet in width.', '(2) The listing label number for all signs shall be provided on the sign permit application, or, if the sign has not been manufactured yet, through Nationally Recognized Testing Laboratory', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14352', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:UT:CITY:HELPER:GENERAL', 'Helper city', 'UT', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'Real estate signs advertising the sale of lots located within a subdivision shall be limited to one sign per entrance to the subdivision, and each sign shall be no greater than 32 square feet in area nor six feet in height.', 'al estate signs advertising the sale or lease of vacant commercial or industrial land shall be limited to one sign per street front, and each sign shall be no greater than 10 feet in height, and 32 square feet in area for property of 10 acr', 'Sign permit review..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14361', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:UT:CITY:SANDY:FREEWAY_PYLON', 'Sandy', 'UT', 'CITY_VERIFIED', 'Up to 200 sq ft', '25 ft', 'Permit required', 'I-15 pylon formula: 100 + 1 sq ft per frontage ft over 100 ft', 'Measured from nearest freeway lane or frontage road, whichever is greater', 'Permanent signs; noncommercial opinion signs exempt', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/ut/sandy/codes/city_code?nodeId=COOR_TIT21LADECO_CH21-26SIOUAD', '14047', '2026-11-30 03:56:03.91+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:UT:CITY:SANDY:GENERAL', 'Sandy city', 'UT', 'CITY_VERIFIED', 'Up to 200 sq ft', '25 ft', 'Permit required', 'I-15 pylon formula: 100 + 1 sq ft per frontage ft over 100 ft', 'Measured from nearest freeway lane or frontage road, whichever is greater', 'Permanent signs; noncommercial opinion signs exempt', 'MUNICIPAL_CONDITIONAL', null, '12508', '2026-11-30 06:32:26.078+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:ALTAVISTA:GENERAL', 'Altavista town', 'VA', 'CITY_VERIFIED', '16 sq ft', '15 ft', 'Permit required', 'The identification sign shall be freestanding, and the maximum sign area shall be limited to one freestanding sign at each major entrance, not to exceed 16 square feet in area or eight feet in height.', 'No freestanding sign shall exceed 15 feet in height measured from the base of the sign or the grade of the nearest street, whichever is higher.', 'Sign permit required..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14365', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:BLACKSBURG:GENERAL', 'Blacksburg town', 'VA', 'CITY_VERIFIED', '12 sq ft', '4 ft', 'Permit required', 'The maximum size sign permitted is 12 square feet, with a maximum height of 9 feet.', 'All monument signs shall have a minimum base height of 18 inches and a maximum of 4 feet.', '(c) A permit shall be required for the repair or modification, including a change in sign faces, of any nonconforming sign.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14368', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:COLONIAL_HEIGHTS:GENERAL', 'Colonial Heights city', 'VA', 'CITY_VERIFIED', '15 sq ft', '10 ft', 'Permit required', '(2) Construction signs shall not exceed 15 square feet per sign.', 'No temporary freestanding signs shall exceed 10 feet in height from the finished grade or be located within five feet of a property line.', 'Signs permitted without a sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14472', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:COVINGTON:GENERAL', 'Covington city', 'VA', 'CITY_VERIFIED', '50 sq ft', '15 ft', 'Permit required', 'feet or less along their principal street frontage, the combined surface area of all signs for the lot shall not exceed 50 square feet.', '(7) **Electronic message board signs.** One electronic message board sign shall be permitted per premises, subject to the regulations set forth in this article, and provided that the sign does not exceed 100 square feet, that the sign not e', 'met: (1) Information on any illumination proposed as part of a sign must be provided by the applicant on the sign permit application.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14363', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:DUMFRIES:GENERAL', 'Dumfries town', 'VA', 'CITY_VERIFIED', '12 sq ft', '20 ft', 'Permit required', 'The total aggregate sign area shall not exceed 12 square feet;', '(8) No more than one directory sign, limited in area to 80 square feet and a height of 20 feet, shall be permitted per entrance from a street or highway.', 'A sign permit shall be required before a sign is erected, altered, or relocated, except as otherwise provided in this secti', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14367', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:FREDERICKSBURG:GENERAL', 'Fredericksburg city', 'VA', 'CITY_VERIFIED', '100 sq ft', '10 ft', 'Permit required', 'are not adjacent to an arterial or collector road may jointly erect 1 freestanding sign off-site, which shall not exceed 10 feet in height and 100 square feet in area.', 'ee or more businesses that are not adjacent to an arterial or collector road may jointly erect 1 freestanding sign off-site, which shall not exceed 10 feet in height and 100 square feet in area.', 'The signs listed in this section are allowed without a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14370', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:HILLSVILLE:GENERAL', 'Hillsville town', 'VA', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'Temporary sign area per lot shall not exceed 32 square feet.', 'Such freestanding monument signs shall not exceed 20 feet in height or 50 square feet in area.', 'No permit shall be required for the following signs, if they are installed in compliance with the provisions of this article.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14369', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:LURAY:GENERAL', 'Luray town', 'VA', 'CITY_VERIFIED', '100 sq ft', '25 ft', 'Permit required', 'ay be up to two square feet for each linear foot of building width to which the sign is attached subject to a maximum of 100 square feet.', 'No wall sign shall exceed 25 feet in height or the lowest part of roof, whichever is lowest.', '**801.3: Sign permit required.** Except as provided herein, no sign shall be erected, installed, used, altered, relocated, replace', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14371', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:MANASSAS:GENERAL', 'Manassas city', 'VA', 'CITY_VERIFIED', '32 sq ft', '25 ft', 'Permit required', 'Maximum sign area shall be 32 square feet.', '(6) Signs more than 25 feet in height.', 'A person may apply to the city for a temporary sign permit for up to 16 additional signs (for a total of 20).', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14366', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:NEWPORT_NEWS:GENERAL', 'Newport News city', 'VA', 'CITY_VERIFIED', '1 sq ft of sign area per linear foot of building frontage per each frontage; minimum 32 sq ft allowed when frontage is l', '15 feet', 'Permit required', 'Building sign area on each building frontage shall be limited to one (1) square foot of sign area per linear foot of that building frontage.', 'Maximum sign height shall be fifteen (15) feet.', 'Unless otherwise provided in this chapter, it shall be unlawful for any person to construct, erect, enlarge, alter or display any sign covered by Article I until a sign permit therefor has been issued by the zoning administrator.', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/va/newport_news/codes/code_of_ordinances?nodeId=CD_ORD_CH33.01SI', '14091', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:POQUOSON:GENERAL', 'Poquoson city', 'VA', 'CITY_VERIFIED', '24 sq ft', '25 ft', 'Permit required', 'or community signs*: One such sign per principal street entrance to a neighborhood, subdivision or community (not to exceed two signs per subdivision, neighborhood or community) shall be permitted with a sign area not to exceed 24 square fe', 'However, the maximum allowable wall sign area per building shall not exceed 250 square feet a maximum of 25 square feet of sign area is permitted for buildings having less than 25 feet of frontage.', 'Prior to the issuance of a sign permit, the applicant shall provide written certification from the sign manufacturer that the light intensity has be', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14364', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:RICHMOND:GENERAL', 'Richmond city', 'VA', 'CITY_VERIFIED', 'B-3 General Business: aggregate area of all signs directed toward/viewed from any street frontage shall not exceed 2 sq ', 'B-3 General Business: freestanding sign shall not exceed 35 feet in height.', 'Permit required', 'The aggregate area of all signs directed toward or intended to be viewed from any street frontage shall not exceed two square feet for each linear foot of lot frontage along the street nor in any case 200 square feet for each street frontage, provided that this shall not be const', 'The total square footage attributable to a freestanding sign shall not exceed 100 square feet in area, nor shall a freestanding sign exceed 35 feet in height.', 'any sign permitted by this article for which a permit to erect a sign is not required by the Virginia Uniform Statewide Building Code or any other building code which may be adopted by the City shall require a certificate of zoning compliance as set forth in Article X, Division 3', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/va/richmond/codes/code_of_ordinances?nodeId=CH30ZO_ARTVSIRE', '14092', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:SOUTH_HILL:GENERAL', 'South Hill town', 'VA', 'CITY_VERIFIED', '600 sq ft', '60 ft', 'Permit required', 'This sign shall be a minimum of 300 square feet and a maximum of 600 square feet in size per sign area and a maximum of 60 feet in height.', 'This sign shall be a minimum of 300 square feet and a maximum of 600 square feet in size per sign area and a maximum of 60 feet in height.', '(10) Approval of sign permit application.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14473', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:STAUNTON:GENERAL', 'Staunton city', 'VA', 'CITY_VERIFIED', '100 sq ft', '30 ft', 'Permit required', '(1) For each shopping center, one ground sign having a maximum area of 100 square feet, maximum overall height of 30 feet, minimum distance from all property lines of five feet indicating the name', '(2) For each individual business, one freestanding sign for each street frontage, which sign shall not exceed 30 square feet, nor exceed the height of 30 feet.', 'No person shall erect, install, remove or change any sign for which a permit is required under the provisions of the Virginia Uniform Statewide Building Code until an approved bond has been filed in', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14362', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VA:CITY:WILLIAMSBURG:GENERAL', 'Williamsburg city', 'VA', 'CITY_VERIFIED', '64 sq ft', '15 ft', 'Permit required', 'Maximum sign area: 64 square feet for each sign.', 'Maximum height: 12 feet; except for decorative bar-iron cresting above the sign which may extend above the 12-foot height to a maximum height of 15 feet, provided that the bar-iron is no larger than 3/4-inch by 1½-inches in cross section.', 'A sign permit and architectural review board approval shall be required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14372', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VT:CITY:JAMAICA:GENERAL', 'Jamaica', 'VT', 'CITY_VERIFIED', '32 sq ft', '20 ft', 'Permit required', 'Each of the three signs allowed shall not be larger than 32 square feet.', 'The highest point of a sign, including its supporting structure, shall not be more than twenty (20) feet.', 'No sign shall be erected, displayed, enlarged, moved or changed unless the Sign Administrator has issued a Sign Permit, except for exempt signs.', 'MUNICIPAL_CONDITIONAL', 'https://www.jamaicavermont.org/wp-content/uploads/2018/09/Sign-Ordinance_Final-Draft_91018.pdf', '14062', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:VT:CITY:RUTLAND:GENERAL', 'Rutland city', 'VT', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', 'exception that gas stations in District E (Yellow) shall be allowed one SIGNS § 1410 freestanding sign with a maximum height of 10 feet and a maximum area of 32 square feet.', 'Gas or fueling stations shall follow the size and height restrictions for their district, with the exception that gas stations in District E (Yellow) shall be allowed one SIGNS § 1410 freestanding sign with a maximum height of 10 feet and a', 'SIGNS § 1405 (a) The following signs do not require a sign permit: (1) Signs on registered and inspected motor vehicles or other rolling stock, except those which are determin', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14373', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:CHEHALIS:GENERAL', 'Chehalis city', 'WA', 'CITY_VERIFIED', '150 sq ft', '30 ft', 'Permit required', 'Each single-tenant building shall be permitted one freestanding sign, with a maximum sign area of one square foot for each linear foot of main street frontage, not to exceed 150 square feet.', 'Freestanding signs shall not exceed 30 feet in height.', 'A permit shall be required for such signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14374', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:CHENEY:GENERAL', 'Cheney city', 'WA', 'CITY_VERIFIED', '64 sq ft', '12 ft', 'Permit required', 'Off-premises/billboard signs shall be no closer than 600 feet from each other, and shall be no larger than 64 square feet in sign area; g.', 'ermanent development signs (subdivision) are allowed one per entrance and shall not exceed 50 square feet and 12 feet in height.', 'Electronic message center sign permit applications must include a copy of the manufacturer''s operating manual, which includes the manufacturer''s re', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14376', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:DAYTON:GENERAL', 'Dayton city', 'WA', 'CITY_VERIFIED', '100 sq ft', '20 ft', 'Permit required', 'The surface area of the combined signs shall not exceed 100 square feet with no individual sign having more than 60 square feet.', 'identification sign or reader board not exceeding 25 square feet in surface area or 20 feet in height measured from ground level to the top of the sign.', 'All signs under this code require a sign permit to erect, alter or relocate a sign, except exempt non-structural signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14377', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:ELLENSBURG:GENERAL', 'Ellensburg city', 'WA', 'CITY_VERIFIED', '50 sq ft', '35 ft', 'Permit required', 'Multifaced signs shall not exceed a maximum of 50 square feet in total sign area.', 'Roof signs or other building-mounted signs which project above the roof line of the building on which the sign is mounted shall be prohibited in all zones except the C-H zone, where they shall not exceed 35 feet in height from ground level.', 'Signs for properties with active construction of a building must obtain a sign permit and specify the amount of time the sign is to be displayed, which in no event shall extend beyond the time a', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14375', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:LONGVIEW:GENERAL', 'Longview city', 'WA', 'CITY_VERIFIED', '32 sq ft', '18 ft', 'Permit required', '(ii) Maximum allowable sign area: 32 square feet on each sign face, regardless of the number of projecting signs.', '(iii) Maximum allowable sign height: 18 feet to top of sign or sign structure.', 'No permit is required for identification signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14380', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:OAK_HARBOR:GENERAL', 'Oak Harbor city', 'WA', 'CITY_VERIFIED', '35 sq ft', '15 ft', 'Permit required', 'The size of any freestanding sign in an RO or C-1 district shall not exceed the following limits, based on the sign setback of the sign: - Minimum Setback: 5 feet from front property line - Maximum Area: 35 square feet (per side) (a) Sign H', 'The height of any freestanding sign in an RO or C-1 district shall not exceed the following limits, based on the sign setback of the sign: - Maximum Height: 15 feet (b) Facade Limitations – Building-Mounted Signs, Roof and Canopy-Mounted Si', 'rials to be utilized in the construction of any such sign shall be approved in advance of the issuance of any sign permit by the administrator of this code.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14474', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:PASCO:GENERAL', 'Pasco city', 'WA', 'CITY_VERIFIED', '32 sq ft', '10 ft', 'Permit required', '16 Campaign signs on private property are limited to 32 square feet in size.', '(3) *Size.* Follow-through sign plates shall not exceed a dimensional standard of 10 feet wide and 12 feet tall.', 'The following signs shall not require application, fee or sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14379', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:PORT_ANGELES:GENERAL', 'Port Angeles city', 'WA', 'CITY_VERIFIED', '200 sq ft', '35 ft', 'Permit required', 'ng mall are more than 15 feet from the street right-of-way, one freestanding sign per street frontage, with a maximum of two such signs per site, may be installed, provided that each sign shall not exceed 20 feet in height and 200 square fe', 'ff-premise sign containing a commercial message unrelated to any use or activity of the property on which the sign is located, including billboards and other outdoor advertising signs not exceeding 300 square feet in total sign area and 35 ', 'll, provided the maximum allowable sign area of that façade is not exceeded, and the sign is part of a master sign permit in the name of the manager of the mall that identifies all of the signs for the shopping mall.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14476', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:PORT_TOWNSEND:GENERAL', 'Port Townsend city', 'WA', 'CITY_VERIFIED', '32 sq ft', '30 ft', 'Permit required', 'udes an intersection of two public rights-of-way, two monument signs are allowed, but together both signs are not to exceed 32 square feet total sign area; 5.', 'Such signs shall include air vents and be limited to 30 feet in width and 24 inches in height;', 'The following types of signs are allowed in all areas without a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14475', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:PULLMAN:GENERAL', 'Pullman city', 'WA', 'CITY_VERIFIED', '24 sq ft', '35 ft', 'Permit required', 'Each nonresidential use is permitted one (1) flush-mounted or ground sign having a maximum sign area of 24 square feet.', 'On buildings that are over 35 feet in height, only flush-mounted signs may be located more than 35 feet above ground level.', '(a) Application for a sign permit will be made on forms provided by the Department of Community Development.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14378', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:RAYMOND:GENERAL', 'Raymond city', 'WA', 'CITY_VERIFIED', '12 sq ft', '16 ft', 'Permit required', 'Four signs per business, per street frontage, each not to exceed four feet in height and 12 square feet in area.', 'remises inflatable or moving sign or display is allowed per business, per street frontage, and may not exceed 16 feet in height.', 'The following signs are exempt from the requirement to obtain a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14381', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:SEATTLE:GENERAL', 'Seattle city', 'WA', 'CITY_VERIFIED', '300 sq ft', '25 ft', 'Permit required', 'The maximum total area of any advertising sign in Downtown Mixed Residential/Commercial (DMR/C) zones shall be 300 square feet, except for visually blocked signs which may be a maximum of 672 square feet.', 'The maximum height for any portion of a pole, projecting or combination sign is 25 feet.', 'A permit is required for all electric signs, and all signs exceeding 5 square feet in area that fall outside the allowances in Sec', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14383', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WA:CITY:VANCOUVER:GENERAL', 'Vancouver city', 'WA', 'CITY_VERIFIED', '9 sq ft', '25 ft', 'Permit required', 'Allowed area: Maximum size of sign shall be 9 sq. ft. per sign face, with a maximum of two sign faces per sign.', 'Height of Sign: Maximum 25 feet to be measured from grade to top of sign.', 'The following shall not require a sign permit: 1.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14382', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:BOYCEVILLE:GENERAL', 'Boyceville village', 'WI', 'CITY_VERIFIED', '6 sq ft', '20 ft', 'Permit required', '(b) Signs listed in this subsection do not require a sign permit: (1) Real estate signs that do not exceed 6 square feet in area, which advertise the sale, rental, or lease of the premises upon which the signs are temporarily loca', '(3) Ground signs shall not exceed 20 feet in height above the mean street grade centerline, shall meet all yard setback requirements for the district in which it', 'If an occupational sign is displayed, a home occupation permit is required.', 'MUNICIPAL_CONDITIONAL', 'https://boyceville.gov/government/ordinances/', '14053', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:BRILLION:GENERAL', 'Brillion city', 'WI', 'CITY_VERIFIED', '60 sq ft', '15 ft', 'Permit required', '(2) The maximum size of any movable animated sign shall be 30 square feet per sign face, up to a maximum of two sign faces; or maximum of 60 square feet per sign structure.', '(4) Pole signs, except those pole signs facing Hwy 10, shall meet the height requirements for the district in which they are located; shall not be less than ten feet above the lot grade or sidewalk and not less than 15 feet above a parking ', 'Sign permit..', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14387', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:BROOKLYN:GENERAL', 'Brooklyn village', 'WI', 'CITY_VERIFIED', '32 sq ft', '18 ft', 'Permit required', '(11) Temporary signs meaning any combination of signs, of any type, which shall not exceed 32 square feet in area, and will not be displayed for a period of more than 30 consecutive days.', 'The maximum height for a freestanding sign shall be 18 feet.', 'Permit fees shall be paid to the building inspector for each sign permit issued under this chapter;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14392', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:CHETEK:GENERAL', 'Chetek city', 'WI', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'The area of such sign shall not exceed, in square footage, the linear front footage of the lot or 300 square feet, whichever is less.', '(2) One ground sign for shopping center identification with the height limitation of 30 feet is permitted.', '(2) The Building Inspector''s failure to either formally grant or deny a sign permit within 15 days of the date an application meeting the requirements of this chapter is filed shall be cause fo', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14384', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:GREEN_BAY:GENERAL', 'Green Bay city', 'WI', 'CITY_VERIFIED', 'C1 General Commercial: 200 sq ft per wall sign (200 sq ft/1,000 sq ft for department store); total attached sign area 40', 'C1 General Commercial: Pole 30 ft; Monument 6 ft', 'Permit required', 'Wall signs: maximum area per sign | 200 sq. ft./1,000 sq. ft. department store a', 'Maximum height of sign | Pole: 30 ft. Monument: 6 ft.', 'All signs, except exempt signs as listed in Section 30-6 , shall be required to submit a site plan, sign details, hold harmless agreement, if necessary, and other information, as regulated in Chapter 44 , Article XIX, to the office of the Zoning Administrator, or their designee, ', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/wi/green_bay/codes/code_of_ordinances?nodeId=COOR_CH30SI', '14093', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:KENOSHA:GENERAL', 'Kenosha city', 'WI', 'CITY_VERIFIED', '15% of total wall area, principal building only', 'B-2: 35 ft max height (B-1/B-3: 25 ft)', 'Permit required', 'Wall * [15% of total wall area—principal building only]', 'B-1: 25'' Max. Ht. B-2: 35'' Max. Ht. B-3: 25'' Max. Ht.', 'A Sign Permit from the Director of the Department of City Inspections shall be required for any Person to erect, place, replace, move, establish, originally paint, construct, install, convert, substantially alter, rebuild, enlarge, remodel, relocate, or illuminate any Sign upon p', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/wi/kenosha/codes/code_of_ordinances?nodeId=SUHITA_CHXVSI', '14094', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:KEWAUNEE:GENERAL', 'Kewaunee city', 'WI', 'CITY_VERIFIED', '24 sq ft', '15 ft', 'Permit required', 'Total area of all signs shall not exceed one square foot per lineal foot of building facade, with ground signs limited to 24 square feet per sign.', 'Ground signs shall not exceed a height of 15 feet.', 'ming sign and is permitted, providing it also meets the following requirements: (1) The sign was covered by a sign permit or variance immediately prior to the date of adoption of this article, if one was required under applicable l', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14393', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:LA_CROSSE:GENERAL', 'La Crosse city', 'WI', 'CITY_VERIFIED', '12 sq ft', '40 ft', 'Permit required', 'In the public-semi public district, incidental signs shall not exceed 12 square feet.', '(4) No off-premises sign shall exceed 40 feet in height measured from the top of the sign structure to the natural grade at the base of the structure.', 'An "A" indicates that a sign type is allowed in the respective zoning district without a sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14477', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:MADISON:GENERAL', 'Madison city', 'WI', 'CITY_VERIFIED', '40% of signable area OR 2 sq ft per lineal foot of building frontage (lineal-foot method capped at 100% of signable area', 'Varies by district, lanes and speed per Table 1. Pole signs max 22 feet overall; monument signs generally 8-13 feet; e.g', 'Permit required', 'The maximum net area of all wall, roof and above-roof signs within a single signable area shall be no more than forty percent (40%) of the signable area or two (2) square feet of signage for each lineal foot of building frontage. When using the lineal foot method, the total net a', 'A Pole sign shall have a maximum height of twenty-two (22) feet, subject to the limits of Table 1.', 'Signs may be erected, moved, enlarged, or reconstructed within the City of Madison as allowed in this Ordinance only when a permit therefor shall have been issued by the Zoning Administrator or designee, except when specifically exempt from permit under Sec. 31.044 or elsewhere i', 'MUNICIPAL_CONDITIONAL', 'https://library.municode.com/wi/madison/codes/code_of_ordinances?nodeId=COORMAWIVOIICH20--31_CH31SICOOR', '14095', '2026-08-02 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:MANITOWOC:GENERAL', 'Manitowoc city', 'WI', 'CITY_VERIFIED', '30 sq ft', '11 ft', 'Permit required', 'd 3 - Projecting Sign - Pylon Sign - Sidewalk Sign **SD-14 Cinema Square PUD** **Monument Sign (MMC 31.420)** Maximum number: | 1 per parcel | Maximum area: | 30 square feet | Maximum area for all signs: | 500 square feet (but not counting ', '(5) A feather sign shall not exceed 11 feet in height and two feet six inches in width.', 'An awning sign containing lettering requires an awning sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14389', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:MENOMONEE_FALLS:GENERAL', 'Menomonee Falls village', 'WI', 'CITY_VERIFIED', '12 sq ft', '70 ft', 'Permit required', '(2) The maximum size of each sign face shall be 12 square feet.', '(4) The overall height of the advertising structure that includes a digital billboard shall not be more than 70 feet in height as measured from the roadway.', '(b) Sign permit.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14478', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:MENOMONIE:GENERAL', 'Menomonie city', 'WI', 'CITY_VERIFIED', '1200 sq ft', '7 ft', 'Permit required', 'oor area shall be limited to a maximum of 600 square feet of sign; buildings over 20,000 square feet shall be limited to 1,200 square feet.', '(For example, if the sign is set back 7 feet from such a lot, it may be no more than 7 feet high.) (c) ...per sign face.', 'If such a sign is suspended over or projects into the public right of way, the issuance and continuation of a sign permit shall be conditioned on the sign owner obtaining and maintaining in force liability insurance of at least $50', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14390', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:NEENAH:GENERAL', 'Neenah city', 'WI', 'CITY_VERIFIED', '40 sq ft', '35 ft', 'Permit required', 'ns within athletic fields, or within immediate proximity thereof, are subject to the following: (a) Signs may not exceed 40 square feet in area.', 'Ground signs are not to exceed 35 feet in height; (5) Setbacks (both single and multiple tenants).', ', enlarge or structurally modify any sign in the City, or cause the same to be done without first obtaining a sign permit for each of the following signs: (1) Wall signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14391', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:PESHTIGO:GENERAL', 'Peshtigo city', 'WI', 'CITY_VERIFIED', '300 sq ft', '30 ft', 'Permit required', 'The area of such sign shall not exceed, in square footage, the lineal front footage of the lot or 300 square feet, whichever is less.', '(2) One ground sign for shopping center identification with the height limitation of 30 feet is permitted.', 'The sign was covered by a proper sign permit prior to the date of adoption of the ordinance from which this article is derived.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14394', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:PLYMOUTH:GENERAL', 'Plymouth city', 'WI', 'CITY_VERIFIED', '11 sq ft', '30 ft', 'Permit required', 'No sign may be larger than 11 square feet.', '(c) Pole signs shall not exceed 20 feet in height in the B-1, B-2, and LI districts, and 30 feet in height in the B-3 and HI districts.', 'the product and price of the merchandise upon which it is located, and is two square feet or less in size, a sign permit is not required.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14386', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:RACINE:GENERAL', 'Racine city', 'WI', 'CITY_VERIFIED', '60 sq ft', '15 ft', 'Permit required', 'The maximum size of the sign may not exceed 60 square feet, including borders, trim, etc.', 'The height of an off-premises sign shall not exceed 15 feet above curb level.', '(e) Unless otherwise permitted in this section, no sign shall be located on, or project above the parapet line of, any roof except upon the granting of a conditional use permit by the common council.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14388', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WI:CITY:WHITEWATER:GENERAL', 'Whitewater city', 'WI', 'CITY_VERIFIED', '12 sq ft', '6 ft', 'Permit required', '→ | 12 square feet per side of a 2-sided and maximum height of 6 feet per sign.', '→ | 12 square feet per side of a 2-sided and maximum height of 6 feet per sign.', 'Temporary business signs do not require a sign permit and are typically used to promote temporary activities.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14385', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WV:CITY:PHILIPPI:GENERAL', 'Philippi city', 'WV', 'CITY_VERIFIED', '12 sq ft', '30 ft', 'Permit required', '(1) The sign face shall not exceed six square feet in area and the sign area shall not exceed 12 square feet.', '(3) Pole signs shall be a maximum height of 20 feet at the street right-of-way line and for each additional five feet of sign setback one foot may be added in sign height not to exceed total sign height of 30 feet.', 'No permit shall be required for these signs;', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14395', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WV:CITY:POINT_PLEASANT:GENERAL', 'Point Pleasant city', 'WV', 'CITY_VERIFIED', '100 sq ft', '100 ft', 'Permit required', '(4) Freestanding signs not over thirty feet in height, having a maximum total sign area of 100 square feet and located not closer than ten feet to any street right-of-way line and not closer than 100 feet to any adjo', 'principal use in such district except for the following modifications: (1) For every square foot by which the sign or outdoor advertising structure exceeds eighty square feet, such setback shall be increased by one-half foot but need not ex', '(1) A separate permit shall be required for the erection of signs regulated in this Zoning Ordinance, except that no permit shall be required for tem', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14479', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WY:CITY:DOUGLAS:GENERAL', 'Douglas city', 'WY', 'CITY_VERIFIED', '20 sq ft', '4 ft', 'Permit required', 'Double-sided sidewalk signs shall not exceed 20 square feet on either side.', 'A freestanding sign shall not exceed 4 feet in height.', 'Any property owner using a portable sign shall obtain a sign permit which shall include documentation verifying compliance with this requirement.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14397', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WY:CITY:PINEDALE:GENERAL', 'Pinedale town', 'WY', 'CITY_VERIFIED', '80 sq ft', '35 ft', 'Permit required', 'The total area of all signs shall not exceed 80 square feet.', 'No sign attached to a structure shall exceed the roof height by more than four feet, and the highest point of any sign shall not exceed 35 feet from ground level.', 'A sign permit must be issued prior to installation of signs controlled by Chapter 475, Article XIX, Signs.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14396', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;

insert into app.sign_code_city_metric_archive (jurisdiction_key, city_name, state_code, metric_origin, max_area, height, permit, area_condition, height_condition, permit_condition, source_scope, source_url, snapshot_id, reviewed_at, updated_at) values ('US:WY:CITY:POWELL:GENERAL', 'Powell city', 'WY', 'CITY_VERIFIED', '50 sq ft', '50 ft', 'Permit required', 'least ten feet above any pedestrian way, as measured from the lower point on the sign; the surface area shall not exceed 50 square feet.', 'splayed is an integral part of the sign, the letters identifying the businesses or professions are uniform in height, and that such a sign will not be erected within 50 feet of a residential district.', 'y, provided that they are in compliance with all applicable laws and regulations, and further provided that a sign permit has been issued by the building official.', 'MUNICIPAL_CONDITIONAL', 'https://huggingface.co/datasets/LocalLaws/LOCUS-v1', '14398', '2026-11-30 00:00:00+00', '2026-11-30 08:36:33.331078+00')
on conflict (jurisdiction_key) do update set
  city_name = excluded.city_name,
  state_code = excluded.state_code,
  metric_origin = excluded.metric_origin,
  max_area = excluded.max_area,
  height = excluded.height,
  permit = excluded.permit,
  area_condition = excluded.area_condition,
  height_condition = excluded.height_condition,
  permit_condition = excluded.permit_condition,
  source_scope = excluded.source_scope,
  source_url = excluded.source_url,
  snapshot_id = excluded.snapshot_id,
  reviewed_at = excluded.reviewed_at,
  updated_at = excluded.updated_at;
