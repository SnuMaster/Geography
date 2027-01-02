'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const MapTools = require('./tokyo-plan-map-tools.cjs');
const Roads = require('../japan-2027/offline-roads');
const Trip = require('../japan-2027/data-model');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file));
if (bundle.revision !== '20261128-tokyo-edo-shitamachi-1') throw Error('Expected the Edo and Shitamachi itinerary');
const osmFile = process.argv[3];
if (!osmFile) throw Error('Pass an OpenStreetMap map.json extract covering Gotokuji and the Setagaya Line stations');
const osm = 'https://www.openstreetmap.org/copyright';
const checkedAt = '2026-11-29';
const { data, routes } = bundle;
const point = (name, [lat, lng]) => ({ name, lat, lng });
const streetData = new Map();

function streetMap(day) {
  if (streetData.has(day)) return streetData.get(day);
  const filename = path.join(MapTools.root, 'assets/offline-streets/tokyo-12', 'day-' + day + '.json.gz');
  const map = JSON.parse(gunzipSync(fs.readFileSync(filename)));
  if (day === 3) {
    const { elements } = JSON.parse(fs.readFileSync(osmFile));
    const nodes = new Map(elements.filter(e => e.type === 'node').map(e => [e.id, e]));
    for (const way of elements.filter(e => e.type === 'way' && Roads.walkable(e.tags))) {
      const geometry = way.nodes.map(id => nodes.get(id));
      if (geometry.every(Boolean)) map.elements.push({ ...way, geometry });
    }
  }
  streetData.set(day, map);
  return map;
}

function walk(day, from, to) {
  const start = MapTools.point(from), end = MapTools.point(to);
  const drawn = Roads.findRoute(streetMap(day), start, end);
  if (!drawn) throw Error('Missing walking route: ' + from.name + ' → ' + to.name);
  const coords = [start, ...drawn.coords, end];
  const distanceM = Math.round(MapTools.length(coords));
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped',
    geometrySource: 'OpenStreetMap 저장 도로 · 보행 경로 탐색', source: osm
  };
}

function visit(day, key, name, jp, time, position, address, description, source, options = {}) {
  const uid = 't27-12-d' + day + '-' + key;
  return {
    ...point(name, position), uid, id: uid, planKey: key, jp, time, address, description, source,
    kind: 'sight', area: day === 11 ? '요코하마' : '도쿄', timeConfidence: 'planned',
    coordinateAccuracy: 'map-reference', coordinateNote: '지도 기준 위치 · 현장 안내 표지 확인',
    details: {
      feature: description, costMin: 0, costMax: 0, costCurrency: 'JPY', costKind: 'admission',
      costConfidence: 'official-current', sourceCheckedAt: checkedAt, sources: [source], ...options
    }
  };
}

function fareRow(part, operator, icYen, paperTicketYen, sources) {
  return {
    operator, from: part.from, to: part.to, fromJa: part.fromJa, toJa: part.toJa,
    lineIds: [part.lineId], icYen, paperTicketYen, currency: 'JPY', status: 'exact', checkedAt, sources
  };
}

function railFare(rows) {
  const icYen = rows.reduce((total, row) => total + row.icYen, 0);
  return {
    min: icYen, max: icYen, icYen, paperTicketYen: rows.reduce((total, row) => total + row.paperTicketYen, 0),
    currency: 'JPY', status: 'exact', checkedAt, passEligible: false, passExtraMin: icYen, passExtraMax: icYen,
    sources: [...new Set(rows.flatMap(row => row.sources))], breakdown: rows, basis: '공표된 성인 편도 운임 · 교통 IC 기준'
  };
}

function leg(from, to, parts, fare, allowance = 0) {
  const result = MapTools.connection(from, to, { parts, fare });
  result.durationMinutes += allowance;
  result.durationLabel = '계획 약 ' + result.durationMinutes + '분';
  result.distanceLabel = result.distanceM >= 1000 ? (result.distanceM / 1000).toFixed(1) + ' km' : result.distanceM + ' m';
  result.expenseUid = from.uid + '-to-' + to.uid;
  const ride = parts.find(part => part.mode === 'rail');
  if (ride) {
    result.routePreference = 'google-maps-live-transit';
    result.routePreferenceNotice = '출발할 때 Google 지도에서 현재 시각의 대중교통 길찾기';
  }
  to.modeFromPrevious = ride?.mode || 'walk';
  to.transportFromPrevious = result.summary + ' · ' + result.durationLabel;
  return result;
}

function insert(day, beforeKey, afterKey, added, connections) {
  const stops = day.variants[0].stops;
  const i = stops.findIndex(s => s.planKey === beforeKey);
  if (i < 0 || stops[i + 1]?.planKey !== afterKey) throw Error('Unexpected stop order on ' + day.date);
  const legs = routes.days[day.n + '-main'];
  const destinations = [stops[i], ...added, stops[i + 1]];
  const replacement = destinations.slice(1).map((to, index) => {
    const from = destinations[index];
    return connections ? connections[index](from, to, legs[i]) : leg(from, to, [walk(day.n, from, to)]);
  });
  stops.splice(i + 1, 0, ...added);
  legs.splice(i, 1, ...replacement);
}

function title(day, name) {
  for (const key of ['title', 'shortTitle', 'summary', 'focus', 'mapSummary']) day[key] = name;
  for (const key of ['title', 'summary', 'focus']) day.variants[0][key] = name;
  day.mapLabel.places = name;
  data.nightRows.find(row => row[0] === day.date)[1] = name;
}

const tok = 'https://www.tokyu.co.jp/railway/sg/';
const catTrain = 'https://www.tokyu.co.jp/railway/nekodensya/timetable/';
const setagayaFare = 'https://www.tokyu.co.jp/railway/sg/howto/';
const odakyuStation = 'https://www.odakyu.jp/station/gotokuji/';
const odakyuFare = 'https://www.odakyu.jp/change/';
const odakyu = 'Odakyu.Odawara', setagaya = 'Tokyu.Setagaya';
const station = (line, name) => MapTools.station(line + '.' + name);
const shimokita = station(odakyu, 'ShimoKitazawa'), gotokuji = station(odakyu, 'Gotokuji');
const miyanosaka = station(setagaya, 'Miyanosaka'), yamashita = station(setagaya, 'Yamashita');
const outbound = MapTools.rail(odakyu, shimokita, gotokuji, { line: '오다큐 오다와라선', minutes: 4 });
const inbound = MapTools.rail(odakyu, gotokuji, shimokita, { line: '오다큐 오다와라선', minutes: 4 });
const tram = MapTools.rail(setagaya, miyanosaka, yamashita, { line: '도큐 세타가야선', minutes: 2 });
tram.departureInfo = {
  kind: 'official-lookup', label: '고양이 전차 운행표',
  description: '공식 운행표에서 날짜별 테마 차량 배차를 확인하세요.',
  source: catTrain
};
const odakyuSources = [odakyuFare, 'https://www.jorudan.co.jp/norikae/route/下北沢_豪徳寺.html'];
const day3 = data.days.find(d => d.n === 3);
const templeUrl = 'https://www.gotokuji.jp/';
const temple = visit(3, 'gotokujiTemple', '고토쿠지', '豪徳寺', '14:00~14:25',
  [35.6482744, 139.6470066], '東京都世田谷区豪徳寺2-24-7',
  '마네키네코가 모여 있는 고토쿠지의 쇼후쿠덴과 삼층탑을 둘러보기.', templeUrl, {
    hours: '경내 06:00~17:00', costNote: '경내 무료 · 마네키네코 구입 별도',
    sources: [templeUrl, 'https://www.gotokuji.jp/manekineko/']
  });
const cat = visit(3, 'setagayaCatTram', '세타가야선 고양이 전차', '幸福の招き猫電車', '14:35~14:55',
  MapTools.point(miyanosaka), '東京都世田谷区宮坂1-24-7',
  '미야노사카역에서 시모타카이도 방면 고양이 전차를 기다렸다가 야마시타역까지 한 정거장 탑승. 배차가 맞지 않으면 일반 세타가야선으로 이동.', catTrain, {
    costLabel: '운임 160엔 · 이동 구간에 합산', costNote: '교통 IC 또는 현금으로 승차할 때 결제.',
    reservationNote: '테마 차량의 1월 10일 배차가 공개되면 공식 운행표를 확인.',
    sources: [catTrain, 'https://www.tokyu.co.jp/railway/nekodensya/', setagayaFare]
  });
insert(day3, 'kichijoji', 'shimokita', [temple, cat], [
  (from, to, previous) => {
    const keioIndex = previous.parts.findIndex(part => part.lineId === 'Keio.Inokashira');
    const prefix = previous.parts.slice(0, keioIndex + 1);
    const keio = prefix.at(-1);
    const interchange = MapTools.connector(point('게이오 시모키타자와역', keio.coords.at(-1)), shimokita, '시모키타자와역 게이오 → 오다큐 환승');
    Object.assign(interchange, { durationMinutes: 4, source: 'https://www.odakyu.jp/station/shimo_kitazawa/' });
    return leg(from, to, [...prefix, interchange, outbound, walk(3, gotokuji, to)],
      railFare([...previous.fare.breakdown, fareRow(outbound, 'Odakyu', 136, 140, odakyuSources)]), 12);
  },
  (from, to) => leg(from, to, [walk(3, from, to)]),
  (from, to) => {
    const transfer = walk(3, yamashita, gotokuji);
    return leg(from, to, [tram, transfer, inbound, walk(3, shimokita, to)],
      railFare([fareRow(tram, 'Tokyu', 160, 160, [setagayaFare, tok]), fareRow(inbound, 'Odakyu', 136, 140, odakyuSources)]), 10);
  }
]);
const stops3 = day3.variants[0].stops;
stops3.find(s => s.planKey === 'shimokita').time = '15:25~16:20';
stops3.find(s => s.planKey === 'bonus').time = '16:35~17:15';
title(day3, '기치조지·고토쿠지·시모키타자와');
day3.note = '기치조지 점심 뒤 고토쿠지와 세타가야선 고양이 전차. 시모키타자와 빈티지숍과 BONUS TRACK을 둘러보고 락칸 저녁.';

const day4 = data.days.find(d => d.n === 4);
const stampUrl = 'https://japan-stamp-hunt.com/stamps/tokyo-station-stamp-jr/';
insert(day4, 'luvfish', 'marunouchi', [
  visit(4, 'tokyoStationStamp', 'JR 도쿄역 종이 스탬프', 'JR東京駅のスタンプ', '14:05~14:15',
    [35.68055, 139.76582], '東京都千代田区丸の内1-9-1 JR東京駅 1F 丸の内南口改札外',
    '도쿄역 1층 마루노우치 남쪽 개찰구 바깥에서 가져온 수첩이나 종이에 역 도장 찍기.', stampUrl, {
      sources: [stampUrl, 'https://www.jreast.co.jp/stamp-rally/pdf/jrstation_list.pdf']
    })
]);

const day7 = data.days.find(d => d.n === 7);
const odaibaUrl = 'https://www.tokyo-odaiba.net/genre/odaiba_marine_park/';
insert(day7, 'kukuru', 'fugetsu', [
  visit(7, 'rainbowBridgeNight', '오다이바 레인보우브리지 야경', 'お台場 自由の女神前デッキ', '17:25~17:45',
    [35.627708, 139.77225], '東京都港区台場1丁目 自由の女神像前',
    '아쿠아시티 앞 자유의 여신상 전망 데크에서 레인보우브리지와 도쿄타워 야경을 보고 18:00 저녁 식당으로 이동.', odaibaUrl)
]);

const day11 = data.days.find(d => d.n === 11);
const nabeUrl = 'https://www.yokohama-akarenga.jp/event/nabe-goya/';
const skateUrl = 'https://akarenga.yafjp.org/event/art_rink_2026_2027/';
const plaza = '神奈川県横浜市中区新港1-1 横浜赤レンガ倉庫 イベント広場';
insert(day11, 'redBrick', 'minatoMiraiView', [
  visit(11, 'nabeGoya', '나베고야 전골 축제', '酒処 鍋小屋 2027', '15:40~16:10',
    [35.452766, 139.642416], plaza,
    '아카렌가 이벤트 광장의 겨울 전골 축제. 일본 각지 전골 18종 중 모츠나베 또는 다른 전골 한 그릇을 골라 맛보기.', nabeUrl, {
      hours: '1/16~1/31 · 월요일 12:00~21:00 (음식 주문 20:30까지)',
      costLabel: '입장 무료 · 음식 별도', costNote: '음식은 현장에서 메뉴별 결제.',
      reservationNote: '행사 광장에 바로 입장. 한 그릇 단품으로도 주문 가능.'
    }),
  visit(11, 'yokohamaArtRink', '아카렌가 야외 아이스스케이트', 'アートリンク in 横浜赤レンガ倉庫', '16:15~16:55',
    [35.4521945, 139.6427253], plaza,
    '아카렌가의 겨울 야외 링크에서 스케이트 대여 후 타기. 장갑과 양말 챙기기.', skateUrl, {
      hours: '1/18 월요일 13:00~19:00', costMin: 1700, costMax: 1700,
      costNote: '성인 1인 · 스케이트 대여 포함',
      reservationNote: '현장 접수. 강우·강풍 시 운영 여부는 공식 안내 확인.'
    })
]);
const stops11 = day11.variants[0].stops;
stops11.find(s => s.planKey === 'redBrick').time = '15:20~15:35';
stops11.find(s => s.planKey === 'minatoMiraiView').time = '17:10~17:35';
day11.mapLabel.places = '차이나타운 · 오산바시 · 나베고야 · 아카렌가 스케이트 · 미나토미라이';
day11.note = '차이나타운 점심과 간식, 오산바시와 아카렌가 전골 축제·스케이트를 즐긴 뒤 기샤미치를 거쳐 웃콘 18:30 저녁.';

const days = [day3, day4, day7, day11];
Trip.prepare({ days }, routes);
for (const day of days) {
  const variant = day.variants[0];
  day.rows = day.schedule = variant.schedule;
  variant.stops.forEach((stop, index) => { stop.selectionId = index; });
  for (const [index, connection] of routes.days[day.n + '-main'].entries()) {
    const from = variant.stops[index], to = variant.stops[index + 1];
    const depart = Trip.minutes(connection.departureLocal?.slice(-5) || from.end);
    if (connection.fromUid !== from.uid || connection.toUid !== to.uid ||
        depart < Trip.minutes(from.end) || connection.durationMinutes > Trip.minutes(to.start) - depart) {
      throw Error('Check timing on ' + day.date + ': ' + from.name + ' → ' + to.name + ' (' + connection.durationMinutes + ' min)');
    }
  }
}
if (MapTools.warnings.length) throw Error(MapTools.warnings.join('\n'));
const revision = '20261129-tokyo-winter-outings-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
bundle.updatedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
console.log('Updated stops and map connections on Jan 10, 11, 14 and 18.');
