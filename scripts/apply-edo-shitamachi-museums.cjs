'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');
const MapTools = require('./tokyo-plan-map-tools.cjs');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file, 'utf8'));
if (bundle.revision !== '20261128-tokyo-national-museum-1') throw Error('Expected the Tokyo plan before the Edo and Shitamachi visits');
const { data, routes } = bundle;

const edoAccess = 'https://www.edo-tokyo-museum.or.jp/en/information/access/';
const edoTickets = 'https://www.edo-tokyo-museum.or.jp/en/information/guide/';
const edoExhibits = 'https://www.edo-tokyo-museum.or.jp/en/p-exhibition/';
const shitaVisitor = 'https://www.taitogeibun.net/shitamachi/kannai/riyou/';
const shitaExhibits = 'https://www.taitogeibun.net/shitamachi/kannai/';
const toeiFares = 'https://www.kotsu.metro.tokyo.jp/subway/fare/regular.html';
const jrFares = 'https://www.jreast.co.jp/2026unchin-kaitei/assets/pdf/pamphlet.pdf';
const osm = 'https://www.openstreetmap.org/copyright';
const checkedAt = '2026-11-28';
const point = (name, [lat, lng]) => ({ name, lat, lng });
const addressSource = address => 'https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(address);

function museum(day, key, name, jp, time, address, coordinates, description, price, source, details) {
  const uid = 't27-12-d' + day + '-' + key;
  return {
    ...point(name, coordinates), uid, id: uid, planKey: key, jp, kind: 'sight', area: '도쿄', address,
    time, description, source, timeConfidence: 'planned',
    coordinateAccuracy: 'address-reference', coordinateNote: '시설 대표 위치 · 현장 입구 안내 확인',
    details: {
      feature: description, costMin: price, costMax: price, costKind: 'admission', costCurrency: 'JPY',
      costConfidence: 'official-current', sourceCheckedAt: checkedAt, ...details
    }
  };
}

const streets = new Map();
function walk(day, from, to, reference) {
  const start = MapTools.point(from), end = MapTools.point(to);
  if (!reference && !streets.has(day)) {
    const file = path.join(MapTools.root, 'assets/offline-streets/tokyo-12', 'day-' + day + '.json.gz');
    streets.set(day, JSON.parse(gunzipSync(fs.readFileSync(file))));
  }
  const polyline = reference || Roads.findRoute(streets.get(day), start, end)?.coords;
  if (!polyline?.length) throw Error('Missing walking route from ' + from.name + ' to ' + to.name);
  const coords = [start, ...polyline, end];
  const distanceM = Math.round(MapTools.length(coords));
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped', source: osm,
    geometrySource: reference ? 'FOSSGIS 보행 경로 · OpenStreetMap' : 'OpenStreetMap 저장 도로 · 보행 경로 탐색'
  };
}

function connector(from, to, durationMinutes, source) {
  const part = MapTools.connector(from, to);
  return { ...part, durationMinutes, source };
}

function fare(part, operator, icYen, paperTicketYen, source) {
  const passEligible = operator === 'Toei';
  const basis = '성인 편도 IC · ' + part.from + ' → ' + part.to;
  const row = {
    operator, from: part.from, to: part.to, fromJa: part.fromJa, toJa: part.toJa,
    lineIds: [part.lineId], icYen, paperTicketYen, currency: 'JPY', status: 'exact',
    checkedAt, sources: [source], basis
  };
  const passExtra = passEligible ? 0 : icYen;
  return {
    min: icYen, max: icYen, icYen, paperTicketYen, currency: 'JPY', status: 'exact',
    checkedAt, passEligible, passExtraMin: passExtra, passExtraMax: passExtra,
    sources: [source], breakdown: [row], basis
  };
}

function leg(from, to, parts, fare, waitMinutes = 0) {
  const result = MapTools.connection(from, to, { parts, fare });
  result.durationMinutes += waitMinutes;
  result.durationLabel = '계획 약 ' + result.durationMinutes + '분';
  result.distanceLabel = result.distanceM >= 1000 ? (result.distanceM / 1000).toFixed(1) + ' km' : result.distanceM + ' m';
  result.expenseUid = from.uid + '-to-' + to.uid;
  const boarding = parts.find(part => ['rail', 'metro'].includes(part.mode));
  if (boarding) {
    result.routePreference = 'google-maps-live-transit';
    result.routePreferenceNotice = '출발할 때 Google 지도에서 현재 시각의 대중교통 길찾기';
  }
  to.modeFromPrevious = boarding?.mode || 'walk';
  to.transportFromPrevious = result.summary + ' · ' + result.durationLabel;
  return result;
}

function setTitle(day, title) {
  for (const key of ['title', 'shortTitle', 'summary', 'focus', 'mapSummary']) day[key] = title;
  for (const key of ['title', 'summary', 'focus']) day.variants[0][key] = title;
  day.mapLabel.places = title;
  data.nightRows = data.nightRows.map(row => row[0] === day.date ? [row[0], title, ...row.slice(2)] : row);
}

const day6 = data.days.find(d => d.n === 6);
{
  const stops = day6.variants[0].stops;
  const lunch = stops.find(s => s.planKey === 'kurofunetei');
  const radio = stops.find(s => s.planKey === 'radio');
  const shops = stops.find(s => s.planKey === 'mandarake');
  const edo = museum(6, 'edoTokyoMuseum', '에도도쿄박물관', '江戸東京博物館', '13:00~14:30',
    '東京都墨田区横網1-4-1', [35.696342, 139.793961],
    '료고쿠 에도도쿄박물관 상설전에서 실물 크기의 니혼바시 다리와 옛 에도 거리 모형을 관람.', 800, edoTickets, {
      hours: '수요일 09:30~17:30 · 상설전 입장 마감 17:00',
      costNote: '성인 상설전 기준 · 특별전 별도',
      reservationNote: '1층 매표소에서 상설전 당일권 구매 가능.',
      thingsToDo: ['6층 상설전 입구의 니혼바시에서 시작해 에도 구역과 도쿄 구역을 둘러보세요.'],
      sources: [edoTickets, edoAccess, edoExhibits, addressSource('東京都墨田区横網1-4-1')]
    });
  const oedo = 'Toei.Oedo', sobu = 'JR-East.ChuoSobuLocal';
  const station = (line, suffix) => MapTools.station(line + '.' + suffix);
  const metro = MapTools.rail(oedo, station(oedo, 'UenoOkachimachi'), station(oedo, 'Ryogoku'), { line: '도에이 오에도선', minutes: 6 });
  const jr = MapTools.rail(sobu, station(sobu, 'Ryogoku'), station(sobu, 'Akihabara'), { line: 'JR 주오·소부선 각역정차', minutes: 5 });
  const okachimachiExit = point('우에노오카치마치역 A5 출입구', [35.7085728, 139.7733596]);
  const ryogokuExit = point('도에이 료고쿠역 A4 출구', [35.6962697, 139.7972192]);
  const jrRyogoku = point('JR 료고쿠역', jr.coords[0]);
  // FOSSGIS reference paths around the renovated museum plaza.
  const fromA4 = [
    [35.696270, 139.797219], [35.696277, 139.797375], [35.696653, 139.797345],
    [35.696643, 139.797231], [35.696617, 139.796983], [35.696552, 139.796991],
    [35.696567, 139.797229], [35.696446, 139.797243], [35.696426, 139.796973],
    [35.696140, 139.796886], [35.696043, 139.796280], [35.696073, 139.795952],
    [35.696118, 139.795641], [35.696215, 139.795072], [35.696176, 139.795063],
    [35.696302, 139.794335], [35.696374, 139.794357], [35.696423, 139.794096],
    [35.696421, 139.793990], [35.696413, 139.793942]
  ];
  const toJR = [
    [35.696413, 139.793942], [35.696351, 139.793584], [35.696421, 139.793142],
    [35.696453, 139.792403], [35.696377, 139.792397], [35.696001, 139.792357],
    [35.695985, 139.792334], [35.695960, 139.792356], [35.695956, 139.792423],
    [35.695923, 139.792932], [35.695815, 139.792921], [35.695800, 139.793131],
    [35.695780, 139.793129], [35.695778, 139.793154]
  ];
  radio.time = '15:00~15:35';
  shops.time = '15:45~16:25';
  const before = stops.indexOf(lunch);
  if (stops[before + 1] !== radio) throw Error('Expected the existing Ueno lunch and Akihabara visits');
  stops.splice(before + 1, 0, edo);
  routes.days['6-main'].splice(before, 1,
    leg(lunch, edo, [
      walk(6, lunch, okachimachiExit),
      connector(okachimachiExit, point(metro.from, metro.coords[0]), 4, 'https://www.kotsu.metro.tokyo.jp/subway/stations/ueno-okachimachi.html'),
      metro,
      connector(point(metro.to, metro.coords.at(-1)), ryogokuExit, 3, edoAccess),
      walk(6, ryogokuExit, edo, fromA4)
    ], fare(metro, 'Toei', 178, 180, toeiFares), 7),
    leg(edo, radio, [
      walk(6, edo, jrRyogoku, toJR), jr,
      walk(6, point(jr.to, jr.coords.at(-1)), radio)
    ], fare(jr, 'JR-East', 155, 160, jrFares), 7)
  );
  setTitle(day6, '우에노·료고쿠 에도도쿄박물관·아키하바라');
  day6.important = '09:30 도쿄국립박물관 · 11:30 쿠로후네테이 1인 예약 승인 대기 · 13:00 에도도쿄박물관.';
}

const day12 = data.days.find(d => d.n === 12);
{
  const stops = day12.variants[0].stops;
  const atre = stops.find(s => s.planKey === 'atreUeno');
  const lunch = stops.find(s => s.planKey === 'noboritei');
  const shita = museum(12, 'shitamachiMuseum', '시타마치 뮤지엄', '台東区立したまちミュージアム', '11:25~12:00',
    '東京都台東区上野公園2-1', [35.709961, 139.772888],
    '우에노 시타마치 뮤지엄에서 옛 도쿄 상점과 가정의 생활용품을 관람.', 300, shitaVisitor, {
      hours: '화요일 09:30~16:30 · 입장 마감 16:00',
      costNote: '성인 입장 기준', reservationNote: '현장 입장권 이용.',
      thingsToDo: ['1층에서 다이쇼 시대 동네를 재현한 상점·주거 공간, 2층에서 메이지~쇼와 시대 생활 자료를 보세요.'],
      sources: [shitaVisitor, shitaExhibits, addressSource('東京都台東区上野公園2-1')]
    });
  atre.time = '10:55~11:10';
  const index = stops.indexOf(atre);
  if (stops[index + 1] !== lunch) throw Error('Expected the existing Ueno shopping and lunch stops');
  stops.splice(index + 1, 0, shita);
  routes.days['12-main'].splice(index, 1,
    leg(atre, shita, [walk(12, atre, shita)]), leg(shita, lunch, [walk(12, shita, lunch)])
  );
  setTitle(day12, '우에노 시타마치·시부야 스카이·신주쿠 야경');
  day12.mapLabel.places = '시타마치 뮤지엄·시부야 스카이·도쿄도청·하네다 T3';
  day12.note = '우에노 시타마치 뮤지엄과 장어덮밥 점심 후 긴자선으로 시부야까지 직통. 신주쿠 미나미루미와 도쿄도청 북쪽 전망대를 본 뒤 호텔에서 짐을 찾아 하네다로 이동.';
  day12.important = '11:25 시타마치 뮤지엄 · ' + day12.important;
}

const days = [day6, day12];
for (const day of days) day.variants[0].stops.forEach((stop, index) => { stop.selectionId = index; });
Trip.prepare({ days }, routes);
for (const day of days) {
  const variant = day.variants[0];
  day.rows = day.schedule = variant.schedule;
  for (const [index, leg] of routes.days[day.n + '-main'].entries()) {
    const from = variant.stops[index], to = variant.stops[index + 1];
    const departure = leg.departureLocal ? leg.departureLocal.slice(-5) : from.end;
    if (leg.fromUid !== from.uid || leg.toUid !== to.uid ||
        Trip.minutes(departure) < Trip.minutes(from.end) ||
        leg.durationMinutes > Trip.minutes(to.start) - Trip.minutes(departure)) {
      throw Error('Check timing between ' + from.name + ' and ' + to.name);
    }
  }
}
if (MapTools.warnings.length) throw Error(MapTools.warnings.join('\n'));
const revision = '20261128-tokyo-edo-shitamachi-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
console.log('Added Edo-Tokyo Museum on Jan 13 and Shitamachi Museum on Jan 19.');
