'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');
const MapTools = require('./tokyo-plan-map-tools.cjs');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file, 'utf8'));
if (bundle.revision !== '20261128-tokyo-tocho-2') throw Error('Expected the Tokyo plan before adding the museum');
const { data, routes } = bundle;
const day = data.days.find(entry => entry.date === '01/13');
const variant = day.variants.find(entry => entry.id === 'main');
const [hotel, market, lunch] = variant.stops;
const legs = routes.days[day.n + '-main'];
const original = legs[0];
const railIndex = original.parts.findLastIndex(part => part.mode === 'rail');
if (market.planKey !== 'ameyoko' || lunch.planKey !== 'kurofunetei' || original.parts[railIndex]?.to !== '우에노') {
  throw Error('Expected the Ueno arrival and the existing lunch stop');
}

const visitor = 'https://www.tnm.jp/modules/r_free_page/index.php?id=113-0&lang=en';
const exhibits = 'https://www.tnm.jp/modules/r_calender/index.php?date=2027-01-13&lang=en';
const guide = 'https://www.tnm.jp/pdf/guide/TokyoNationalMuseumMapandGuide_en.pdf';
const gate = 'https://www.openstreetmap.org/node/2295385740';
const uid = 't27-12-d6-tokyoNationalMuseum';
const description = '도쿄국립박물관 본관에서 일본 미술 상설전 관람. 정문으로 입장.';
const museum = {
  uid, id: uid, planKey: 'tokyoNationalMuseum', kind: 'sight', area: '도쿄',
  name: '도쿄국립박물관 본관', jp: '東京国立博物館 本館',
  lat: 35.7176952, lng: 139.7756087, address: '東京都台東区上野公園13-9',
  source: visitor, coordinateAccuracy: 'map-reference', coordinateNote: '도쿄국립박물관 정문',
  time: '09:30~10:40', timeConfidence: 'planned', description,
  details: {
    feature: description, hours: '수요일 09:30~17:00 · 입장 마감 16:30',
    costKind: 'admission', costCurrency: 'JPY', costMin: 1000, costMax: 1000,
    costConfidence: 'official-current', costNote: '성인 상설전 기준 · 특별전 별도',
    reservationNote: '상설전 일반권은 정문 매표소 또는 공식 온라인 판매처에서 구매 가능.',
    thingsToDo: [
      '본관에서 일본 회화·공예 등 상설전을 둘러보세요.',
      '본관 일부 전시실(2~4실)은 정비로 휴실이에요. 당일 개방 전시실은 공식 전시 일정에서 확인하세요.'
    ],
    sources: [visitor, exhibits, guide, gate], sourceCheckedAt: '2026-11-28'
  }
};

const streetFile = path.join(MapTools.root, 'assets/offline-streets/tokyo-12/day-6.json.gz');
const streets = JSON.parse(gunzipSync(fs.readFileSync(streetFile)));
function walk(from, to, minimumMinutes = 0) {
  const start = MapTools.point(from), end = MapTools.point(to);
  const route = Roads.findRoute(streets, start, end);
  if (!route?.coords?.length) throw Error('Missing walking route to ' + to.name);
  const coords = [start, ...route.coords, end];
  const distanceM = Math.round(MapTools.length(coords));
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.max(minimumMinutes, Math.ceil(distanceM / 65)), geometryAccuracy: 'mapped',
    geometrySource: 'OpenStreetMap 저장 도로 · 보행 경로 탐색', source: 'https://www.openstreetmap.org/copyright'
  };
}

const rail = original.parts[railIndex];
const [lat, lng] = rail.coords.at(-1);
const parkExit = { name: 'JR 우에노역 공원 출구', lat: 35.7146309, lng: 139.7765102 };
const stationExit = MapTools.connector({ name: 'JR 우에노역', lat, lng }, parkExit, 'JR 우에노역 공원 개찰구·출구 연결');
Object.assign(stationExit, { durationMinutes: 4, source: visitor });
const parts = [...original.parts.slice(0, railIndex + 1), stationExit, walk(parkExit, museum, 10)];
const durationMinutes = parts.reduce((total, part) => total + part.durationMinutes, 0) + 3;
const toMuseum = MapTools.connection(hotel, museum, {
  ...original, parts, minutes: durationMinutes, durationLabel: '계획 약 ' + durationMinutes + '분'
});
toMuseum.distanceLabel = (toMuseum.distanceM / 1000).toFixed(1) + ' km';
const toMarket = MapTools.connection(museum, market, { parts: [walk(museum, market)] });
toMarket.distanceLabel = (toMarket.distanceM / 1000).toFixed(1) + ' km';
toMarket.expenseUid = 't27-12-d6-museum-to-ameyoko';

hotel.time = '08:00~08:30';
market.time = '11:00~11:20';
museum.modeFromPrevious = 'rail';
museum.transportFromPrevious = toMuseum.summary + ' · ' + toMuseum.durationLabel;
market.modeFromPrevious = 'walk';
market.transportFromPrevious = '도보 약 ' + toMarket.durationMinutes + '분';
variant.stops.splice(1, 0, museum);
variant.stops.forEach((stop, i) => { stop.selectionId = i; });
legs.splice(0, 1, toMuseum, toMarket);

const title = '도쿄국립박물관·아메요코·아키하바라';
for (const key of ['title', 'shortTitle', 'summary', 'focus', 'mapSummary']) day[key] = title;
for (const key of ['title', 'summary', 'focus']) variant[key] = title;
day.mapLabel.places = title;
day.important = '09:30 도쿄국립박물관 본관 관람 · 11:30 쿠로후네테이 1인 예약 승인 대기.';
data.nightRows = data.nightRows.map(row => row[0] === day.date ? [row[0], title, ...row.slice(2)] : row);

Trip.prepare({ days: [day] }, routes);
day.rows = day.schedule = variant.schedule;
for (const [i, leg] of legs.entries()) {
  const from = variant.stops[i], to = variant.stops[i + 1];
  if (leg.fromUid !== from.uid || leg.toUid !== to.uid ||
      leg.durationMinutes > Trip.minutes(to.start) - Trip.minutes(from.end)) {
    throw Error('Check the route and travel time after ' + from.name);
  }
}
const revision = '20261128-tokyo-national-museum-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
console.log('Added the Tokyo National Museum on Jan 13 before Ameyoko and lunch.');
