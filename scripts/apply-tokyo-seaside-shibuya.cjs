'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const MapTools = require('./tokyo-plan-map-tools.cjs');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file));
if (bundle.revision !== '20261129-tokyo-shorter-walks-1') throw Error('Expected the shorter walks itinerary');
const { data, routes } = bundle;
const osm = 'https://www.openstreetmap.org/copyright';
const checkedAt = '2026-11-29';
const day = n => data.days.find(d => d.n === n);
const stops = n => day(n).variants[0].stops;
const legs = n => routes.days[n + '-main'];
const byKey = (n, key) => stops(n).find(s => s.planKey === key);
const point = (name, [lat, lng]) => ({ name, lat, lng });
const maps = new Map();

function map(n) {
  if (!maps.has(n)) {
    const filename = path.join(MapTools.root, 'assets/offline-streets/tokyo-12', 'day-' + n + '.json.gz');
    maps.set(n, JSON.parse(gunzipSync(fs.readFileSync(filename))));
  }
  return maps.get(n);
}

function walk(n, from, to, extraMap) {
  const start = MapTools.point(from), end = MapTools.point(to);
  const streets = map(n);
  const roads = extraMap ? { elements: [...streets.elements, ...map(extraMap).elements] } : streets;
  const route = Roads.findRoute(roads, start, end);
  if (!route) throw Error('Missing walking route: ' + from.name + ' → ' + to.name);
  const coords = [start, ...route.coords, end];
  const distanceM = Math.round(MapTools.length(coords));
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped',
    geometrySource: 'OpenStreetMap 저장 도로 · 보행 경로 탐색', source: osm
  };
}

function exitLink(from, to, minutes, source, label = '역내·출입구 연결') {
  return { ...MapTools.connector(from, to, label), durationMinutes: minutes, source };
}

function leg(from, to, parts, options = {}) {
  const { fare, wait = 0, note } = options;
  const result = MapTools.connection(from, to, { parts, fare });
  result.durationMinutes += wait;
  result.durationLabel = '계획 약 ' + result.durationMinutes + '분';
  result.distanceLabel = result.distanceM >= 1000 ? (result.distanceM / 1000).toFixed(1) + ' km' : result.distanceM + ' m';
  result.expenseUid = from.uid + '-to-' + to.uid;
  const train = parts.find(p => ['rail', 'metro'].includes(p.mode));
  if (train) result.routePreference = 'google-maps-live-transit';
  if (note) result.note = note;
  to.modeFromPrevious = train?.mode || 'walk';
  to.transportFromPrevious = result.summary + ' · ' + result.durationLabel;
  return result;
}

function visit(n, key, name, jp, time, position, address, description, source, details = {}) {
  const uid = 't27-12-d' + n + '-' + key;
  return {
    ...point(name, position), uid, id: uid, planKey: key, jp, time, address, description, source,
    kind: 'sight', area: n === 11 ? '요코하마' : '도쿄', timeConfidence: 'planned',
    coordinateAccuracy: 'map-reference', coordinateNote: '지도 기준 위치 · 시설과 출입구 현장 안내 확인',
    details: {
      feature: description, costMin: 0, costMax: 0, costCurrency: 'JPY', costKind: 'admission',
      costConfidence: 'official-current', sourceCheckedAt: checkedAt, sources: [source], ...details
    }
  };
}

function insertBefore(n, anchor, stop, approach, onward) {
  const i = stops(n).findIndex(s => s.planKey === anchor);
  if (i < 1) throw Error('Missing ' + anchor + ' on ' + day(n).date);
  const from = stops(n)[i - 1], to = stops(n)[i];
  const before = approach ? approach(from, stop, legs(n)[i - 1]) : [walk(n, from, stop)];
  const after = onward ? onward(stop, to) : [walk(n, stop, to)];
  stops(n).splice(i, 0, stop);
  legs(n).splice(i - 1, 1, leg(from, stop, before), leg(stop, to, after));
}

function setTitle(n, title) {
  const d = day(n);
  for (const key of ['title', 'shortTitle', 'summary', 'focus', 'mapSummary']) d[key] = title;
  for (const key of ['title', 'summary', 'focus']) d.variants[0][key] = title;
  d.mapLabel.places = title;
  data.nightRows.find(row => row[0] === d.date)[1] = title;
}

{
  const n = 1, dining = byKey(n, 'omoideYokocho'), hotel = stops(n).at(-1);
  const storeUrl = 'https://www.donki.com/store/shop_detail.php?shop_id=442';
  const store = {
    ...visit(n, 'megaDonkiShibuya', 'MEGA 돈키호테 시부야 본점', 'MEGAドン・キホーテ渋谷本店', '20:15~20:55',
      [35.6603467, 139.6977274], '東京都渋谷区宇田川町28-6',
      '오모이데 요코초 저녁 뒤 JR로 시부야 이동. 메가돈키 본점에서 생활용품과 간식 쇼핑.', storeUrl, {
        hours: '24시간 영업', costKind: 'shopping', costMin: null, costMax: null,
        costConfidence: 'unknown', costLabel: '구매 품목별'
      }),
    kind: 'shopping'
  };
  const returnReference = legs(10).at(-1);
  const railIndex = returnReference.parts.findIndex(p => p.lineId === 'JR-East.Yamanote');
  const inbound = returnReference.parts[railIndex];
  const outbound = {
    ...inbound,
    from: inbound.to, to: inbound.from, fromJa: inbound.toJa, toJa: inbound.fromJa,
    coords: inbound.coords.slice().reverse()
  };
  const west = point('JR 신주쿠역 서쪽 개찰구', [35.6911751, 139.6999883]);
  const hachiko = point('JR 시부야역 하치코 출입구', [35.659224, 139.7010234]);
  const shinjuku = point('JR 신주쿠역 야마노테선 승강장', outbound.coords[0]);
  const shibuya = point('JR 시부야역 야마노테선 승강장', inbound.coords[0]);
  const jrShinjuku = 'https://www.jreast.co.jp/estation/stations/866.html';
  const jrShibuya = 'https://www.jreast.co.jp/estation/stations/808.html';
  const jr = returnReference.fare.breakdown.find(row => row.operator === 'JR-East');
  const fareRow = { ...jr, from: outbound.from, to: outbound.to, fromJa: outbound.fromJa, toJa: outbound.toJa };
  const goFare = {
    min: jr.icYen, max: jr.icYen, icYen: jr.icYen, paperTicketYen: jr.paperTicketYen,
    currency: 'JPY', status: 'exact', checkedAt, passEligible: false,
    passExtraMin: jr.icYen, passExtraMax: jr.icYen, sources: jr.sources, breakdown: [fareRow]
  };
  legs(n).splice(5, 2,
    leg(dining, store, [
      walk(n, dining, west), exitLink(west, shinjuku, 4, jrShinjuku), outbound,
      exitLink(shibuya, hachiko, 4, jrShibuya), walk(n, hachiko, store, 10)
    ], { fare: goFare, wait: 6, note: 'JR 신주쿠역 서쪽 개찰구 → 야마노테선 시부야·시나가와 방면 → 시부야 하치코 출입구 → 메가돈키 시부야 본점.' }),
    leg(store, hotel, [
      walk(n, store, hachiko, 10), exitLink(hachiko, shibuya, 4, jrShibuya),
      ...returnReference.parts.slice(railIndex)
    ], { fare: returnReference.fare, wait: 10, note: '시부야 하치코 출입구 → JR 야마노테선 신주쿠 방면 → 오에도선으로 환승 → 니시신주쿠 고초메.' })
  );
  stops(n).splice(6, 1, store);
  hotel.time = '21:45~22:00';
  data.nightRows.find(row => row[0] === day(n).date)[2] = hotel.time;
  dining.description = dining.details.feature = '신주쿠역 서쪽 골목에서 야키토리나 모츠야키를 먹은 뒤 JR로 시부야 메가돈키에 이동.';
  setTitle(n, '입국·오모이데 요코초·시부야 메가돈키');
  day(n).note = '13:20 나리타 T2 · 15:18 나리타 익스프레스 · 호텔 체크인. 오에도선으로 신주쿠 오모이데 요코초 저녁, JR로 시부야 메가돈키.';
}

{
  const n = 7;
  const footbathUrl = 'https://www.toyosu-senkyakubanrai.jp/faq';
  const bay = visit(n, 'toyosuBayFootbath', '도요스 8층 바다 전망 족욕 정원', '千客万来足湯庭園 8F', '12:20~12:38',
    [35.64597, 139.782909], '東京都江東区豊洲6-5-1 豊洲千客万来 温浴棟8階',
    '센캬쿠반라이 8층에서 무료 족욕을 하며 도쿄만과 레인보우브리지를 보기.', footbathUrl, {
      thingsToDo: ['온욕동 엘리베이터에서 8층 무료 족욕 정원(千客万来足湯庭園) 안내를 따라 이동.'],
      sources: [footbathUrl, 'https://www.metro.tokyo.lg.jp/information/press/2024/01/2024012903']
    });
  bay.coordinateNote = '온욕동 지도 기준 위치 · 족욕 정원은 8층';
  const senkyaku = byKey(n, 'senkyaku');
  senkyaku.time = '11:30~12:12';
  const toLunch = legs(n)[stops(n).indexOf(senkyaku)].parts;
  insertBefore(n, 'ikinoya', bay,
    (from, to) => [exitLink(from, to, 5, footbathUrl, '센캬쿠반라이 8층 엘리베이터')],
    from => [exitLink(from, senkyaku, 5, footbathUrl, '센캬쿠반라이 엘리베이터 하행'), ...toLunch]);

  const deckUrl = 'https://www.odaiba-decks.com/facility/detail/22';
  const deck = visit(n, 'odaibaDecksSea', '오다이바 덱스 해변 전망 데크', 'デックス東京ビーチ 3F シーサイドデッキ', '16:00~16:18',
    [35.6291201, 139.775441], '東京都港区台場1-6-1 デックス東京ビーチ 3F',
    '덱스 3층 바다 쪽 야외 데크에서 오다이바 모래 해변과 도쿄만을 보기.', deckUrl, {
      sources: [deckUrl, 'https://www.gotokyo.org/jp/see-and-do/nature/waterfront/tokyo-bay-beaches.html']
    });
  insertBefore(n, 'decks', deck);
  byKey(n, 'decks').time = '16:25~16:45';
  day(n).note += ' 도요스 8층 족욕 정원에서 도쿄만, 덱스 데크에서 해변, 저녁 전에 레인보우브리지 야경.';
  day(n).mapLabel.places = '도요스 시장·바다 전망 족욕·오다이바 해변·레인보우브리지';
}

{
  const n = 11;
  const harborUrl = 'https://www.city.yokohama.lg.jp/kanko-bunka/minato/yokohamako/gaiyo/zonohana/zounohana.html';
  const harbor = visit(n, 'zonohanaHarborView', '조노하나 항구 전망 산책로', '象の鼻地区 山下臨港線プロムナード', '15:00~15:12',
    [35.4503883, 139.6424924], '神奈川県横浜市中区海岸通1丁目 山下臨港線プロムナード',
    '오산바시에서 붉은 벽돌 창고로 이어지는 산책로에서 조노하나 방파제와 항구 바다를 바라보기.', harborUrl);
  byKey(n, 'osanbashi').time = '14:10~14:45';
  insertBefore(n, 'redBrick', harbor, (from, to, previous) => {
    const connector = previous.parts[0];
    const walkway = point('오산바시 공개 보행로', connector.coords.at(-1));
    return [connector, walk(n, walkway, to)];
  });
  day(n).note = '차이나타운 점심과 간식 뒤 오산바시 전망 데크·조노하나 항구. 아카렌가 겨울 행사와 기샤미치 산책 후 18:30 웃콘 저녁.';
  day(n).mapLabel.places = '차이나타운·오산바시·조노하나 항구·아카렌가·기샤미치';
}

const changed = [1, 7, 11];
Trip.prepare({ days: changed.map(day) }, routes);
for (const n of changed) {
  const d = day(n), planned = stops(n);
  d.rows = d.schedule = d.variants[0].schedule;
  planned.forEach((s, i) => { s.selectionId = i; });
  for (const [i, route] of legs(n).entries()) {
    const [from, to] = planned.slice(i, i + 2);
    const start = Trip.minutes(route.departureLocal?.slice(-5) || from.end);
    if (route.fromUid !== from.uid || route.toUid !== to.uid ||
        start < Trip.minutes(from.end) || route.durationMinutes > Trip.minutes(to.start) - start) {
      throw Error('Check timing on ' + d.date + ': ' + from.name + ' → ' + to.name + ' (' + route.durationMinutes + ' min)');
    }
  }
}
const revision = '20261129-tokyo-seaside-shibuya-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
bundle.updatedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
