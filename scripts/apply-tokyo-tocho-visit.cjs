'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');
const MapTools = require('./tokyo-plan-map-tools.cjs');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file, 'utf8'));
if (bundle.revision !== '20261128-tokyo-budget-meals-1') {
  throw Error('Expected the Tokyo plan before the government observatory visit');
}
const { data, routes } = bundle;
const day = data.days.find(d => d.n === 12);
const variant = day.variants.find(v => v.id === 'main');
const legs = routes.days['12-main'];
const index = variant.stops.findIndex(s => s.planKey === 'shinjukuMinamillumi');
const [illumination, hotel, haneda] = variant.stops.slice(index);
const departure = legs.at(-1).departureLocal;
if (!illumination || haneda?.uid !== 't27-12-hanedaT3' || departure !== '2027-01-19T20:50') {
  throw Error('Expected the scheduled evening airport connection after the hotel');
}

const official = 'https://www.zaimu.metro.tokyo.lg.jp/tochousha/goannai/tenbou';
const building = 'https://www.metro.tokyo.lg.jp/about/chosha';
const map = 'https://www.openstreetmap.org/node/2388566136';
const uid = 't27-12-d12-tochoNorthObservatory';
const description = '도쿄도청 제1본청사 45층 북쪽 전망대에서 무료 야경. 1층 전용 엘리베이터 이용.';
const tocho = {
  uid, id: uid, planKey: 'tochoNorthObservatory', kind: 'sight', area: '도쿄',
  name: '도쿄도청 북쪽 전망대', jp: '東京都庁 北展望室',
  address: '東京都新宿区西新宿2-8-1 第一本庁舎45階',
  lat: 35.6899139, lng: 139.6916135, source: official,
  coordinateAccuracy: 'map-reference', coordinateNote: '북쪽 타워 대표점 · 제1본청사 1층에서 입장',
  time: '18:20~19:05', timeConfidence: 'planned', description,
  details: {
    feature: description, costMin: 0, costMax: 0, costKind: 'admission', costCurrency: 'JPY',
    costConfidence: 'official-current', sourceCheckedAt: '2026-11-28', sources: [official, building, map],
    hours: '남쪽 전망대 휴실일 북쪽 전망대 09:30~22:00 · 입장 마감 21:30',
    reservationNote: '무료 현장 입장 · 1/19는 셋째 화요일로 남쪽이 정기 휴실. 임시 휴실 여부는 공식 안내 확인.',
    thingsToDo: [
      '제1본청사 1층에서 북쪽 전망대 전용 엘리베이터를 타세요.',
      '입장 대기까지 포함한 방문 시간이에요. 19:05에는 호텔로 이동하세요.'
    ]
  }
};

const streetFile = path.join(MapTools.root, 'assets/offline-streets/tokyo-12/day-12.json.gz');
const streets = JSON.parse(gunzipSync(fs.readFileSync(streetFile)));
function walkingLeg(from, to) {
  const start = MapTools.point(from), end = MapTools.point(to);
  const route = Roads.findRoute(streets, start, end);
  if (!route?.coords?.length) throw Error('Missing walking route between ' + from.name + ' and ' + to.name);
  const coords = [start, ...route.coords, end];
  const distanceM = Math.round(MapTools.length(coords));
  const part = {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped',
    geometrySource: 'OpenStreetMap 저장 도로 · 보행 경로 탐색', source: 'https://www.openstreetmap.org/copyright'
  };
  const leg = MapTools.connection(from, to, { parts: [part] });
  leg.distanceLabel = (leg.distanceM / 1000).toFixed(1) + ' km';
  leg.expenseUid = from.uid + '-to-' + to.uid;
  to.modeFromPrevious = 'walk';
  to.transportFromPrevious = '도보 약 ' + leg.durationMinutes + '분';
  return leg;
}

hotel.time = '19:25~19:55';
const [pickupTime] = hotel.time.split('~');
hotel.description = hotel.details.feature = `${pickupTime}부터 호텔 프런트에서 짐 수령. 20:50에 하네다공항 제3터미널로 출발.`;
const checkout = variant.stops[0];
checkout.description = checkout.details.feature = `10:00까지 체크아웃. 프런트에 당일 짐 보관과 ${pickupTime} 수령이 가능한지 확인.`;
data.lodgingBooking.details = data.lodgingBooking.details.map(note =>
  note.replace('18:30 수령', pickupTime + ' 수령')
);
variant.stops.splice(index + 1, 0, tocho);
legs.splice(index, 1, walkingLeg(illumination, tocho), walkingLeg(tocho, hotel));
variant.stops.forEach((stop, position) => { stop.selectionId = position; });

day.mapLabel.places = '시부야 스카이·도쿄도청·하네다 T3';
day.note = '긴자선으로 시부야까지 직통. 신주쿠 미나미루미와 도쿄도청 북쪽 전망대를 본 뒤 호텔에서 짐을 찾아 하네다로 이동.';
day.important = '14:40 시부야 스카이 입장 목표 · 18:20 도쿄도청 북쪽 전망대 · 19:25~19:55 APA 호텔 짐 수령 · 20:50 출발 · 22:15 하네다 제3터미널 도착 목표.';
Trip.prepare({ days: [day] }, routes);
day.rows = day.schedule = variant.schedule;

for (const i of [index, index + 1]) {
  const from = variant.stops[i], to = variant.stops[i + 1], leg = legs[i];
  if (leg.durationMinutes > Trip.minutes(to.start) - Trip.minutes(from.end)) {
    throw Error('Insufficient walking time from ' + from.name + ' to ' + to.name);
  }
}
const revision = '20261128-tokyo-tocho-2';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
console.log('Added the Jan 19 north observatory with walking routes and kept the Haneda departure.');
