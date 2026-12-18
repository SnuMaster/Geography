'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const MapTools = require('./tokyo-plan-map-tools.cjs');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file));
if (bundle.revision !== '20261129-tokyo-cultural-stops-1') throw Error('Expected the cultural stops itinerary');
const { data, routes } = bundle;
const osm = 'https://www.openstreetmap.org/copyright';
const toeiFare = 'https://www.kotsu.metro.tokyo.jp/subway/fare/regular.html';
const metroFare = 'https://www.tokyometro.jp/ticket/types/regular/index.html';
const jrFare = 'https://www.jreast.co.jp/2026unchin-kaitei/assets/pdf/pamphlet.pdf';
const toeiStation = 'https://www.kotsu.metro.tokyo.jp/subway/stations/';
const hotelAccess = 'https://www.apahotel.com/resort/nishishinjuku-tower/access/';
const checkedAt = '2026-11-29';
const point = (name, [lat, lng]) => ({ name, lat, lng });
const day = n => data.days.find(d => d.n === n);
const stops = n => day(n).variants[0].stops;
const legs = n => routes.days[n + '-main'];
const index = (n, key) => stops(n).findIndex(s => s.planKey === key);
const station = (line, id) => MapTools.station(line + '.' + id);
const platform = (part, side) => point(part[side] + '역 승강장', side === 'from' ? part.coords[0] : part.coords.at(-1));
const isRail = part => part.mode === 'metro' || part.mode === 'rail';
const maps = new Map();

function walk(n, from, to, reference) {
  const a = MapTools.point(from), b = MapTools.point(to);
  if (!reference && !maps.has(n)) {
    const filename = path.join(MapTools.root, 'assets/offline-streets/tokyo-12', 'day-' + n + '.json.gz');
    maps.set(n, JSON.parse(gunzipSync(fs.readFileSync(filename))));
  }
  const reviewed = reference || Roads.findRoute(maps.get(n), a, b)?.coords;
  if (!reviewed?.length) throw Error('Missing walking route on day ' + n + ': ' + from.name + ' → ' + to.name);
  const coords = [a, ...reviewed, b];
  const distanceM = Math.round(MapTools.length(coords));
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped',
    geometrySource: reference ? 'OpenStreetMap · 확인된 보행 경로 역방향' : 'OpenStreetMap 저장 도로 · 보행 경로 탐색',
    source: osm
  };
}

function indoor(from, to, durationMinutes, source, line = '역내·출입구 연결') {
  return { ...MapTools.connector(from, to, line), durationMinutes, source };
}

function access(n, from, entry, parts, exit, to, stationSources, minutes) {
  const first = parts[0], last = parts.at(-1);
  return [
    walk(n, from, entry),
    indoor(entry, platform(first, 'from'), minutes[0], stationSources[0]),
    ...parts,
    indoor(platform(last, 'to'), exit, minutes[1], stationSources[1]),
    walk(n, exit, to)
  ];
}

function fare(parts, source) {
  const boarding = parts.filter(isRail);
  const first = boarding[0], last = boarding.at(-1);
  const eligible = first.mode === 'metro';
  const icYen = eligible ? 178 : 155;
  const paperTicketYen = eligible ? 180 : 160;
  const operator = first.lineId.split('.')[0];
  const basis = '성인 편도 교통 IC' + (boarding.length > 1 ? ' · 개찰구를 나가지 않고 같은 노선 환승' : '');
  const row = {
    operator, from: first.from, to: last.to, fromJa: first.fromJa, toJa: last.toJa, lineIds: [first.lineId],
    icYen, paperTicketYen, currency: 'JPY', status: 'exact', checkedAt, sources: [source], basis
  };
  return {
    min: icYen, max: icYen, icYen, paperTicketYen, currency: 'JPY', status: 'exact', checkedAt,
    passEligible: eligible, passExtraMin: eligible ? 0 : icYen, passExtraMax: eligible ? 0 : icYen,
    sources: [source], breakdown: [row], basis
  };
}

function leg(from, to, parts, extra = {}) {
  const mapped = MapTools.connection(from, to, {
    parts, fare: extra.fare, summary: extra.summary, minutes: extra.minutes
  });
  delete mapped.minutes;
  mapped.durationLabel = '계획 약 ' + mapped.durationMinutes + '분';
  mapped.distanceLabel = mapped.distanceM >= 1000 ? (mapped.distanceM / 1000).toFixed(1) + ' km' : mapped.distanceM + ' m';
  mapped.expenseUid = from.uid + '-to-' + to.uid;
  const service = parts.find(isRail);
  if (service) mapped.routePreference = 'google-maps-live-transit';
  if (extra.note) mapped.note = extra.note;
  to.modeFromPrevious = service?.mode || 'walk';
  to.transportFromPrevious = mapped.summary + ' · ' + mapped.durationLabel;
  return mapped;
}

const oedo = 'Toei.Oedo';
const nishiExit = point('니시신주쿠 고초메역 A2 출입구', [35.6895221, 139.6840827]);
const westExit = point('신주쿠니시구치역 D3 출입구', [35.693296, 139.6992736]);
const tochoExit = point('도초마에역 A4 출입구', [35.6902282, 139.6917301]);
const nishiSource = toeiStation + 'nishi-shinjuku-gochome.html';
const westSource = toeiStation + 'shinjuku-nishiguchi.html';
const tochoSource = toeiStation + 'tochomae.html';
const nishi = { ...station(oedo, 'NishiShinjukuGochome'), name: '니시신주쿠 고초메' };
const tocho = station(oedo, 'Tochomae');
const west = station(oedo, 'ShinjukuNishiguchi');
const oedoLabel = '도에이 오에도선';
const oedoOptions = { mode: 'metro', line: oedoLabel, minutes: 2 };

// The Oedo loop touches Tochomae twice. Slice the existing mapped E27→E29
// track at the western platforms, and use the other platforms for E01.
const throughWest = legs(1)[3].parts.find(p => p.lineId === oedo);
const branchPlatform = station(oedo, 'Tochomae.1');
const nearest = throughWest.coords.reduce((best, coord, i) =>
  MapTools.dist(coord, branchPlatform) < MapTools.dist(throughWest.coords[best], branchPlatform) ? i : best, 0);
const branch = throughWest.coords.slice(nearest);
if (MapTools.length(branch) > 1000 || MapTools.dist(branch[0], branchPlatform) > 30) throw Error('Wrong Tochomae branch geometry');

function branchRide(inbound) {
  const from = inbound ? nishi : tocho, to = inbound ? tocho : nishi;
  const coords = inbound ? branch.slice().reverse() : branch;
  return {
    mode: 'metro', line: oedoLabel, lineId: oedo, from: from.name, to: to.name, fromJa: from.jp, toJa: to.jp,
    sourceFromId: inbound ? nishi.stationId : branchPlatform.stationId,
    sourceToId: inbound ? branchPlatform.stationId : nishi.stationId,
    coords, distanceM: Math.round(MapTools.length(coords)), durationMinutes: 2,
    geometryAccuracy: 'mapped', geometrySource: throughWest.geometrySource, source: throughWest.source
  };
}

function oedoShinjuku(from, to, returning) {
  const first = returning ? MapTools.rail(oedo, west, tocho, oedoOptions) : branchRide(true);
  const last = returning ? branchRide(false) : MapTools.rail(oedo, tocho, west, oedoOptions);
  const transfer = indoor(platform(first, 'to'), platform(last, 'from'), 4, tochoSource, '도초마에역 · 오에도선 같은 개찰구 내 환승');
  const stations = returning ? [westExit, nishiExit] : [nishiExit, westExit];
  const sources = returning ? [westSource, nishiSource] : [nishiSource, westSource];
  const parts = access(1, from, stations[0], [first, transfer, last], stations[1], to, sources, [3, 3]);
  const rideNote = returning ? 'D3로 들어가 도초마에 방면 탑승. 도초마에에서 네리마·히카리가오카 방면으로 환승 후 니시신주쿠 고초메 A2.' :
    '호텔 앞 A2에서 도초마에 방면 탑승. 도초마에에서 이다바시·료고쿠 방면으로 환승 후 신주쿠니시구치 D3.';
  return leg(from, to, parts, {
    fare: fare(parts, toeiFare), summary: '도에이 오에도선 · 도초마에 환승',
    minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 11), note: rideNote
  });
}

{
  const [hotel, dinner, donki, night] = stops(1).slice(-4);
  legs(1)[4] = oedoShinjuku(hotel, dinner, false);
  legs(1)[6] = oedoShinjuku(donki, night, true);
  day(1).note += ' · 저녁 이동은 오에도선 신주쿠니시구치역 D3 · 도초마에에서 환승.';
  dinner.details.sources.push(westSource, hotelAccess);
}

{
  const n = 4, i = index(n, 'tower'), [from, to] = stops(n).slice(i, i + 2);
  const mits = 'Toei.Mita';
  const ride = MapTools.rail(mits, station(mits, 'Onarimon'), station(mits, 'Uchisaiwaicho'),
    { mode: 'metro', line: '도에이 미타선', minutes: 2 });
  const routeToTower = legs(n)[i - 1].parts.at(-1);
  const exit = point('우치사이와이초역 A7 출구', [35.6706942, 139.7557955]);
  const parts = [
    walk(n, from, platform(ride, 'from'), routeToTower.coords.slice().reverse()),
    ride,
    indoor(platform(ride, 'to'), exit, 4, toeiStation + 'uchisaiwaicho.html'),
    walk(n, exit, to)
  ];
  legs(n)[i] = leg(from, to, parts, {
    fare: fare(parts, toeiFare), minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 8),
    note: '오나리몬역에서 미타선을 타고 한 정거장. 우치사이와이초역 A7에서 히비야공원 방면.'
  });
  from.time = '16:25~17:30';
}

{
  const n = 6, i = index(n, 'myojin'), [from, to] = stops(n).slice(i, i + 2);
  const ginza = 'TokyoMetro.Ginza';
  const ride = MapTools.rail(ginza, station(ginza, 'Suehirocho'), station(ginza, 'UenoHirokoji'),
    { mode: 'metro', line: '도쿄메트로 긴자선', minutes: 2 });
  const entry = point('스에히로초역 3번 출입구', [35.702755, 139.771463]);
  const exit = point('우에노히로코지역 A7 출구', [35.708018, 139.7754156]);
  const parts = access(n, from, entry, [ride], exit, to,
    ['https://www.tokyometro.jp/station/suehirocho/', 'https://www.tokyometro.jp/station/ueno-hirokoji/'], [2, 5]);
  legs(n)[i] = leg(from, to, parts, {
    fare: fare(parts, metroFare), minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 5),
    note: '긴자선 한 정거장 · 우에노히로코지역에서 오카치마치 방면 A7 출구로 이동.'
  });
}

{
  const n = 9, i = index(n, 'kabukizaTsuchigumo');
  if (i < 1) throw Error('Missing Kabukiza stop');
  stops(n).splice(i, 1);
  const [itoya, muji] = stops(n).slice(i - 1, i + 1);
  legs(n).splice(i - 1, 2, leg(itoya, muji, [walk(n, itoya, muji)]));
  muji.time = '14:25~15:20';
  stops(n)[index(n, 'drug')].time = '15:40~16:15';
  day(n).important = '12:30 오코메토 오카즈 현장 점심 · 16:45 아트 아쿠아리움 · 18:00 긴자 스시 덴 1인 예약.';
}

{
  const n = 10, i = index(n, 'harakadoCover'), [from, to] = stops(n).slice(i, i + 2);
  const fuku = 'TokyoMetro.Fukutoshin';
  const harajuku = { ...station(fuku, 'MeijiJingumae'), name: '메이지진구마에(하라주쿠)' };
  const ride = MapTools.rail(fuku, harajuku, station(fuku, 'Shibuya'),
    { mode: 'metro', line: '도쿄메트로 후쿠토신선', minutes: 2 });
  const entry = point('메이지진구마에역 7번 출입구', [35.6680084, 139.7048427]);
  const exit = point('시부야역 B1 출구', [35.6616257, 139.7024633]);
  const parts = access(n, from, entry, [ride], exit, to,
    ['https://www.tokyometro.jp/station/meiji-jingumae/', 'https://www.tokyometro.jp/station/shibuya/'], [3, 5]);
  legs(n)[i] = leg(from, to, parts, {
    fare: fare(parts, metroFare), minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 6),
    note: '하라카도 앞 7번 출입구 → 후쿠토신선 한 정거장 → 시부야 B1에서 PARCO로 이동.'
  });
  to.time = '16:45~17:35';
}

{
  const n = 11, i = index(n, 'minatoMiraiView'), [from, to] = stops(n).slice(i, i + 2);
  const jr = 'JR-East.KeihinTohokuNegishi';
  const ride = MapTools.rail(jr, station(jr, 'Sakuragicho'), station(jr, 'Yokohama'),
    { mode: 'rail', line: 'JR 게이힌토호쿠·네기시선', minutes: 3 });
  const entry = point('JR 사쿠라기초역 북쪽 개찰구 동쪽 출입구', [35.4514369, 139.630865]);
  const exit = point('JR 요코하마역 기타히가시구치 A', [35.4670338, 139.6240765]);
  const parts = access(n, from, entry, [ride], exit, to,
    ['https://www.jreast.co.jp/estation/station/info.aspx?StationCd=740', 'https://www.yokohama-bayquarter.com/access/'], [3, 5]);
  legs(n)[i] = leg(from, to, parts, {
    fare: fare(parts, jrFare), minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 10),
    note: '기샤미치에서 사쿠라기초역 북쪽 개찰구로 이동. JR 한 정거장 후 요코하마역 기타히가시구치 A에서 베이쿼터 연결 보도교 이용.'
  });
}

{
  const n = 12, i = index(n, 'shibuyaSky');
  const [from, sompo, terrace, observatory, hotel] = stops(n).slice(i, i + 5);
  const previous = legs(n)[i];
  const railIndex = previous.parts.findIndex(isRail);
  const prefix = previous.parts.slice(0, railIndex + 2);
  const lastPart = prefix.at(-1);
  const shinjuku = point('JR 신주쿠역 신남쪽 개찰구 방면', lastPart.coords.at(-1));
  const approach = walk(n, shinjuku, terrace);
  const returnWalk = legs(n)[i + 1].parts.find(p => p.mode === 'walk');
  const next = leg(from, terrace, [...prefix, approach], {
    fare: previous.fare, minutes: previous.durationMinutes - previous.parts.at(-1).durationMinutes + approach.durationMinutes
  });
  terrace.time = '16:25~16:45';
  sompo.time = '17:05~17:45';
  observatory.time = '18:05~18:55';
  stops(n).splice(i + 1, 2, terrace, sompo);
  const branchToHotel = branchRide(false);
  const parts = access(n, observatory, tochoExit, [branchToHotel], nishiExit, hotel, [tochoSource, nishiSource], [5, 3]);
  legs(n).splice(i, 4,
    next,
    leg(terrace, sompo, [walk(n, terrace, sompo, returnWalk.coords.slice().reverse())]),
    leg(sompo, observatory, [walk(n, sompo, observatory)]),
    leg(observatory, hotel, parts, {
      fare: fare(parts, toeiFare), minutes: parts.reduce((sum, p) => sum + p.durationMinutes, 8),
      note: '도초마에역 A4에서 네리마·히카리가오카 방면으로 탑승. 한 정거장 뒤 니시신주쿠 고초메 A2에서 호텔로 이동.'
    }));
  day(n).note = '우에노 시타마치와 장어덮밥 점심 후 시부야. 신주쿠 서던테라스 → SOMPO 미술관 → 도청 전망대 순서로 본 뒤 오에도선 한 정거장으로 호텔에서 짐을 찾아 하네다로 이동.';
  day(n).important = day(n).important.replace('18:20 도쿄도청', '18:05 도쿄도청');
}

const changed = [1, 4, 6, 9, 10, 11, 12];
Trip.prepare({ days: changed.map(day) }, routes);
for (const n of changed) {
  const d = day(n);
  d.rows = d.schedule = d.variants[0].schedule;
  stops(n).forEach((stop, i) => { stop.selectionId = i; });
  for (const [i, route] of legs(n).entries()) {
    const [from, to] = stops(n).slice(i, i + 2);
    const departure = Trip.minutes(route.departureLocal?.slice(-5) || from.end);
    if (route.fromUid !== from.uid || route.toUid !== to.uid ||
        departure < Trip.minutes(from.end) || route.durationMinutes > Trip.minutes(to.start) - departure) {
      throw Error('Check timing on ' + d.date + ': ' + from.name + ' → ' + to.name + ' (' + route.durationMinutes + ' min)');
    }
  }
}
if (MapTools.warnings.length) throw Error(MapTools.warnings.join('\n'));
const revision = '20261129-tokyo-shorter-walks-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
bundle.updatedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
