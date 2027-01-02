'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');

const root = path.join(__dirname, '../japan-2027');
const file = path.join(root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file));
if (bundle.revision !== '20261129-tokyo-winter-outings-1') throw Error('Expected the Tokyo winter outings itinerary');
const { data, routes } = bundle;
const osm = 'https://www.openstreetmap.org/copyright';
const checkedAt = '2026-11-29';

function visit(day, key, name, jp, time, [lat, lng], address, description, source, details) {
  const uid = 't27-12-d' + day + '-' + key;
  return {
    uid, id: uid, planKey: key, name, jp, time, lat, lng, address, description, source,
    area: '도쿄', kind: 'sight', timeConfidence: 'planned',
    coordinateAccuracy: 'map-reference', coordinateNote: '시설 지도 위치 · 현장 안내 확인',
    details: {
      feature: description, costMin: null, costMax: null, costCurrency: 'JPY', costKind: 'admission',
      costConfidence: 'unknown', sourceCheckedAt: checkedAt, sources: [source], ...details
    }
  };
}

function walkingLeg(map, from, to) {
  const point = ({ lat, lng }) => [lat, lng];
  const start = point(from), end = point(to);
  const path = Roads.findRoute(map, start, end);
  if (!path) throw Error('Missing walking route: ' + from.name + ' → ' + to.name);
  const coords = [start, ...path.coords, end];
  const distanceM = Math.round(path.distanceM + path.startOffsetM + path.endOffsetM);
  const durationMinutes = Math.ceil(distanceM / 65);
  const part = {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM, durationMinutes,
    geometryAccuracy: 'mapped', geometrySource: 'OpenStreetMap 저장 도로 · 보행 경로 탐색', source: osm
  };
  const durationLabel = '도보 약 ' + durationMinutes + '분';
  to.modeFromPrevious = 'walk';
  to.transportFromPrevious = durationLabel;
  return {
    fromUid: from.uid, toUid: to.uid, from: from.name, to: to.name, parts: [part],
    expenseUid: from.uid + '-to-' + to.uid, private: false, distanceM, walkDistanceM: distanceM,
    distanceLabel: distanceM < 1000 ? distanceM + ' m' : (distanceM / 1000).toFixed(1) + ' km',
    durationMinutes, durationLabel, summary: '도보',
    fare: { min: 0, max: 0, icYen: 0, currency: 'JPY', status: 'exact', passEligible: false, breakdown: [], sources: [osm] }
  };
}

function insertBefore(day, anchor, stop) {
  const stops = day.variants[0].stops;
  const index = stops.findIndex(s => s.planKey === anchor || s.name === anchor);
  if (index <= 0) throw Error('Missing ' + anchor + ' on ' + day.date);
  const map = JSON.parse(gunzipSync(fs.readFileSync(path.join(root, 'assets/offline-streets/tokyo-12/day-' + day.n + '.json.gz'))));
  routes.days[day.n + '-main'].splice(index - 1, 1,
    walkingLeg(map, stops[index - 1], stop), walkingLeg(map, stop, stops[index]));
  stops.splice(index, 0, stop);
}

function title(day, name) {
  for (const key of ['title', 'shortTitle', 'summary', 'focus', 'mapSummary']) day[key] = name;
  for (const key of ['title', 'summary', 'focus']) day.variants[0][key] = name;
  day.mapLabel.places = name;
  data.nightRows.find(row => row[0] === day.date)[1] = name;
}

const day1 = data.days.find(d => d.n === 1);
const alleyUrl = 'https://shinjuku-omoide.com/map';
const dinner = visit(1, 'omoideYokocho', '오모이데 요코초 야키토리 저녁', '新宿西口思い出横丁', '18:55~19:40',
  [35.69268, 139.69966], '東京都新宿区西新宿1丁目2', '신주쿠역 서쪽 골목에서 야키토리나 모츠야키를 먹고 돈키호테로 이동.', alleyUrl, {
    costKind: 'food', costLabel: '메뉴·가게별 상이', mealSlot: '저녁', menu: '야키토리 · 모츠야키',
    reservationNote: '현장에서 자리 있는 가게를 선택. 주문 전에 메뉴 가격과 기본 안주(오토시) 요금 확인.',
    sources: [alleyUrl, 'https://www.gotokyo.org/en/spot/63/index.html']
  });
dinner.kind = 'food';
dinner.foodKey = dinner.planKey;
data.food[dinner.foodKey] = {
  name: dinner.name, jp: dinner.jp, area: dinner.address, order: dinner.details.menu,
  budget: dinner.details.costLabel, note: dinner.details.reservationNote, url: alleyUrl
};
insertBefore(day1, 'donkiKabukicho', dinner);
const stops1 = day1.variants[0].stops;
stops1.find(s => s.planKey === 'donkiKabukicho').time = '19:50~20:30';
stops1.at(-1).time = '21:10~21:30';
data.nightRows.find(row => row[0] === day1.date)[2] = stops1.at(-1).time;
day1.meals.push(dinner.name);
day1.mealNotes = day1.mealNotes.filter(meal => meal.slot !== '저녁');
title(day1, '입국·신주쿠 오모이데 요코초·돈키호테');
day1.note += ' · 호텔 체크인 뒤 오모이데 요코초 야키토리 저녁';

const day9 = data.days.find(d => d.n === 9);
const kabukiUrl = 'https://www.kabukiweb.net/theatres/kabukiza/kabukiza_january_2027/';
const ticketUrl = 'https://www.kabukiweb.net/about/ticket/single-act-tickets/4thlevel/';
const show = visit(9, 'kabukizaTsuchigumo', '가부키자 츠치구모 단막 · 후보', '歌舞伎座 土蜘 一幕見席', '14:30~15:20',
  [35.669468, 139.767989], '東京都中央区銀座4-12-15 歌舞伎座', '신년 낮 공연의 마지막 작품 〈츠치구모〉. 14:30~15:20은 임시 시간대로, 단막 시작 시각이 공개되면 맞춰 조정.', kabukiUrl, {
    costLabel: '단막권 가격 공개 대기', reservationNote: '4층 한 작품 관람권은 관람 전날 12:00에 온라인 예매 시작. 당일 잔여석은 1층 단막 매표소에서 확인.',
    thingsToDo: ['공연 시간이 맞지 않거나 표를 구하기 어려우면 이토야·MUJI 쇼핑으로 진행.'],
    sources: [kabukiUrl, ticketUrl, 'https://www.kabukiweb.net/theatres/kabukiza/kabukiza-information/']
  });
show.timeConfidence = 'target';
insertBefore(day9, 'muji', show);
const stops9 = day9.variants[0].stops;
stops9.find(s => s.planKey === 'muji').time = '15:35~16:00';
stops9.find(s => s.planKey === 'drug').time = '16:10~16:30';
day9.important += ' 가부키자 〈츠치구모〉 단막은 시간표 확인 후 선택.';

const day10 = data.days.find(d => d.n === 10);
const coverUrl = 'https://coverharakado.jp/space/';
const library = visit(10, 'harakadoCover', '하라카도 잡지 도서관 COVER', 'ハラカド 2F 雑誌の図書館 COVER', '15:55~16:15',
  [35.668339, 139.704769], '東京都渋谷区神宮前6-31-21 東急プラザ原宿「ハラカド」2F',
  '하라카도 2층에서 1960년대부터 나온 일본 패션·디자인 잡지를 무료로 열람.', coverUrl, {
    costMin: 0, costMax: 0, costConfidence: 'official-current', hours: '11:00~21:00'
  });
const stops10 = day10.variants[0].stops;
insertBefore(day10, '시부야 PARCO 6층', library);
stops10.find(s => s.planKey === 'omotesando').time = '14:50~15:45';
day10.note += ' 캣스트리트에서 하라카도 2층 COVER를 거쳐 시부야 PARCO로 이동.';

const days = [day1, day9, day10];
Trip.prepare({ days }, routes);
for (const day of days) {
  const variant = day.variants[0];
  day.rows = day.schedule = variant.schedule;
  variant.stops.forEach((stop, i) => { stop.selectionId = i; });
  for (const [i, leg] of routes.days[day.n + '-main'].entries()) {
    const from = variant.stops[i], to = variant.stops[i + 1];
    const departure = Trip.minutes(leg.departureLocal?.slice(-5) || from.end);
    if (leg.fromUid !== from.uid || leg.toUid !== to.uid || departure < Trip.minutes(from.end) ||
      leg.durationMinutes > Trip.minutes(to.start) - departure) {
      throw Error('Check timing on ' + day.date + ': ' + from.name + ' → ' + to.name + ' (' + leg.durationMinutes + ' min)');
    }
  }
}
const revision = '20261129-tokyo-cultural-stops-1';
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
bundle.updatedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
