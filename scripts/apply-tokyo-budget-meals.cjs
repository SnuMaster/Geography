'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Trip = require('../japan-2027/data-model');
const Roads = require('../japan-2027/offline-roads');
const MapTools = require('./tokyo-plan-map-tools.cjs');

const file = path.join(MapTools.root, 'trip-update.json');
const bundle = JSON.parse(fs.readFileSync(process.argv[2] || file, 'utf8'));
if (bundle.revision !== '20261128-tokyo-shibuya-final-day-1') {
  throw Error('Expected the Tokyo plan before the meal budget update');
}
const { data, routes } = bundle;
const changed = new Set();
const revision = '20261128-tokyo-budget-meals-1';

function dayPlan(number) {
  const day = data.days.find(entry => entry.n === number);
  const variant = day.variants.find(entry => entry.id === 'main');
  changed.add(day);
  return { day, stops: variant.stops, legs: routes.days[number + '-main'] };
}

function priceMeal(stop, menu, price, source, note, confidence = 'official-current') {
  const details = stop.details;
  Object.assign(details, {
    menu, costMin: price, costMax: price, costCurrency: 'JPY', costKind: 'food',
    costConfidence: confidence, costNote: '표시한 메뉴의 1인 공표가 · 추가 주문 별도',
    sources: [...new Set([source, ...details.sources])], sourceCheckedAt: '2026-11-28'
  });
  Object.assign(data.food[stop.foodKey], {
    order: menu, budget: price.toLocaleString('ko-KR') + '엔', note, url: source
  });
}

function replaceMeal(day, stops, index, key, place) {
  const old = stops[index];
  const uid = 't27-12-d' + day.n + '-main-' + key;
  const { menu, price, hours, reservationNote, extraSources, confidence, ...location } = place;
  const stop = {
    ...location,
    uid, id: uid, planKey: key, foodKey: key, selectionId: index,
    kind: 'food', area: old.area, timeConfidence: 'planned',
    coordinateAccuracy: 'map-reference', coordinateNote: '매장 건물 대표점 · 현장 입구 확인',
    details: {
      feature: location.description, mealSlot: old.details.mealSlot, address: location.address,
      reservationNote, hours, sources: extraSources
    }
  };
  stops[index] = stop;
  day.meals = day.meals.map(name => name === old.name ? stop.name : name);
  delete data.food[old.foodKey];
  data.food[key] = { name: stop.name, jp: stop.jp, area: stop.address };
  priceMeal(stop, menu, price, stop.source, reservationNote, confidence);
  return stop;
}

function streetWalk(number, from, to, verifiedCoords) {
  const name = path.join(MapTools.root, 'assets/offline-streets/tokyo-12', 'day-' + number + '.json.gz');
  const start = MapTools.point(from);
  const end = MapTools.point(to);
  const streets = JSON.parse(gunzipSync(fs.readFileSync(name)));
  const route = verifiedCoords || Roads.findRoute(streets, start, end)?.coords;
  if (!route?.length) throw Error('Missing walking route to ' + to.name);
  const coords = [start, ...route, end];
  const distanceM = Math.round(MapTools.length(coords));
  if (distanceM > Math.max(175, 1.8 * MapTools.dist(from, to))) {
    throw Error('Check the walking route to ' + to.name + ' (' + distanceM + ' m)');
  }
  return {
    mode: 'walk', line: '도보', from: from.name, to: to.name, coords, distanceM,
    durationMinutes: Math.ceil(distanceM / 65), geometryAccuracy: 'mapped',
    geometrySource: verifiedCoords ? 'FOSSGIS 보행 경로 · OpenStreetMap' : 'OpenStreetMap 저장 도로 · 보행 경로 탐색',
    source: 'https://www.openstreetmap.org/copyright'
  };
}

function arrival(stop, leg, mode) {
  stop.modeFromPrevious = mode;
  stop.transportFromPrevious = leg.summary + ' · ' + leg.durationLabel;
}

{
  const { day, stops, legs } = dayPlan(5);
  const station = stops[2];
  const park = stops[4];
  const originalBus = legs[2];
  const fudo = replaceMeal(day, stops, 3, 'fudoEkimae', {
    name: '호토 후도 가와구치코역 앞점', jp: 'ほうとう不動 河口湖駅前店',
    lat: 35.4988696785, lng: 138.7686629632, address: '山梨県南都留郡富士河口湖町船津3631-2 丸文ビル1F',
    time: '11:45~12:33', menu: '후도 호토 (채소 된장 국수)', price: 1320,
    description: '가와구치코역 맞은편에서 채소와 된장 국물의 후도 호토. 식사 후 12:45 레드라인 탑승.',
    hours: '11:00~19:00 · 면 소진 시 종료',
    reservationNote: '현장 방문 · 줄이 길어 12:45 버스가 빠듯하면 13:00편 이용.',
    source: 'https://tabelog.com/yamanashi/A1903/A190303/19004308/dtlrvwlst/B524919754/',
    extraSources: ['https://tabiiro.jp/gourmet/s/309269-minamitsuru-houtou-fudou_kawaguchikoekimae/menu/', 'https://tabelog.com/yamanashi/A1903/A190303/19004308/dtlmap'],
    confidence: 'source-reference'
  });
  station.time = '11:28~11:38';
  station.description = station.details.feature = '후지회유 11호 도착 · 역 앞 호토 식당으로 도보 이동.';
  station.details.thingsToDo = ['역 앞 레드라인 정류장 위치를 확인한 뒤 길 건너 식당으로 이동해요.'];
  park.time = '13:16~14:32';
  park.details.thingsToDo = [
    ...park.details.thingsToDo.slice(0, -1),
    '자연생활관 정류장에서 14:42 레드라인 → 가와구치코 미술관 14:50.'
  ];
  // FOSSGIS foot route via the west crosswalk, which the offline graph misses.
  const crosswalk = [
    [35.498284, 138.768789], [35.498322, 138.768791], [35.498344, 138.768334],
    [35.49836, 138.768319], [35.498405, 138.768318], [35.498699, 138.768331],
    [35.498673, 138.768392], [35.498665, 138.76862], [35.498665, 138.768638],
    [35.498723, 138.768641], [35.498773, 138.768643]
  ];
  legs[2] = MapTools.connection(station, fudo, { parts: [streetWalk(day.n, station, fudo, crosswalk)] });
  arrival(fudo, legs[2], 'walk');

  const busIndex = originalBus.parts.findIndex(part => part.mode === 'bus');
  const bus = originalBus.parts[busIndex];
  const boardingConnector = originalBus.parts[busIndex - 1];
  const alightingConnector = originalBus.parts[busIndex + 1];
  const [lat, lng] = originalBus.busRoute.boarding.point;
  const access = streetWalk(day.n, fudo, { name: '가와구치코역 레드라인 정류장', lat, lng });
  const [, mealEnd] = fudo.time.split('~');
  const untilDeparture = Trip.minutes(originalBus.busRoute.boarding.departure.slice(0, 5)) - Trip.minutes(mealEnd);
  const waitMinutes = untilDeparture - access.durationMinutes;
  if (waitMinutes < 0) throw Error('Insufficient time to reach the Red Line');
  const busRoute = { ...originalBus.busRoute, accessMinutes: access.durationMinutes, egressMinutes: 0, waitMinutes };
  const durationMinutes = untilDeparture + bus.durationMinutes;
  legs[3] = MapTools.connection(fudo, park, {
    ...originalBus, parts: [access, boardingConnector, bus, alightingConnector],
    fare: originalBus.fare, busRoute, durationMinutes,
    durationLabel: '계획 약 ' + durationMinutes + '분'
  });
  legs[3].note = originalBus.note;
  arrival(park, legs[3], 'bus');
  day.important = '후지회유 11호 11:28 가와구치코역 도착 · 역 앞에서 호토 점심 · 12:45 레드라인 → 오이시공원 13:12 · 오이시공원 14:42 레드라인 · 미술관 정류장 15:50 레드라인 → 가와구치코역 16:09 · 후지회유 48호 17:41 출발.';
}

{
  const { stops } = dayPlan(6);
  const kuro = stops.find(stop => stop.planKey === 'kurofunetei');
  priceMeal(kuro, kuro.details.menu, 2200, 'https://www.kurofunetei.co.jp/pages/menu', data.food.kurofunetei.note);
}

{
  const { stops } = dayPlan(8);
  const katsura = stops.find(stop => stop.planKey === 'katsura');
  priceMeal(katsura, katsura.details.menu, 1150, katsura.source, data.food.katsura.note, 'source-reference');
}

{
  const { day, stops, legs } = dayPlan(9);
  const previous = stops[2];
  const { uid, name, time, kind, diningBooking } = previous;
  day.replacedDiningBookings = [{
    key: previous.foodKey, uid, name, time, kind, diningBooking,
    url: 'https://restaurant.ikyu.com/rsMain/rsYCnfAuth.asp',
    source: 'https://restaurant.ikyu.com/109864'
  }];
  const okome = replaceMeal(day, stops, 2, 'okomeOkazu', {
    name: '오코메토 오카즈 히가시긴자점', jp: '土鍋炊きご飯 おこめとおかず 東銀座店',
    lat: 35.669132, lng: 139.768631, address: '東京都中央区銀座4-14-15 サントル銀座4丁目201',
    time: '12:30~13:10', menu: '치킨 난반 정식', price: 1265,
    description: '토요일 점심 · 솥밥에 새콤달콤한 치킨 난반과 타르타르소스를 곁들인 정식.',
    hours: '토요일 11:30~16:59 점심 메뉴 · 주문 마감 안내 확인',
    reservationNote: '점심은 현장 방문. 가라아게 정식은 1,045엔.',
    source: 'https://okometookazu-higashiginza.owst.jp/lunches',
    extraSources: ['https://okometookazu-higashiginza.owst.jp/map']
  });
  const temple = stops[1], itoya = stops[3];
  const templeExit = legs[1].parts[0];
  const [lat, lng] = templeExit.coords.at(-1);
  const gate = { name: '쓰키지 혼간지 출입구', lat, lng };
  legs[1] = MapTools.connection(temple, okome, { parts: [templeExit, streetWalk(day.n, gate, okome)] });
  legs[2] = MapTools.connection(okome, itoya, { parts: [streetWalk(day.n, okome, itoya)] });
  arrival(okome, legs[1], 'walk');
  arrival(itoya, legs[2], 'walk');
  day.note = '히가시긴자에서 치킨 난반 정식 점심, 저녁은 긴자 스시 덴 오마카세.';
  day.important = '12:30 오코메토 오카즈 현장 점심 · 16:45 아트 아쿠아리움 · 18:00 긴자 스시 덴 1인 예약.';
}

{
  const { stops } = dayPlan(10);
  const negishi = stops.find(stop => stop.planKey === 'negishi');
  negishi.description = negishi.details.feature = '점심 · 얇게 썬 붉은 우설에 보리밥, 마, 꼬리곰탕을 곁들인 간코짱 정식.';
  priceMeal(negishi, '간코짱 우설 정식', 1500, 'https://www.negishi.co.jp/menu/', negishi.description);
}

{
  const { stops } = dayPlan(11);
  const santon = stops.find(stop => stop.planKey === 'santon');
  santon.description = santon.details.feature = '점심 · 산톤 2호점 대표 물만두 10개와 코코넛 소스.';
  priceMeal(santon, '물만두 10개', 990, 'https://tabelog.com/kanagawa/A1401/A140105/14097614/dtlmenu/', santon.description, 'source-reference');
}

Trip.prepare({ days: [...changed] }, routes);
for (const day of changed) day.rows = day.schedule = day.variants[0].schedule;
for (const [number, indices] of [[5, [2, 3]], [9, [1, 2]]]) {
  const { stops, legs } = dayPlan(number);
  for (const index of indices) {
    const leg = legs[index], from = stops[index], to = stops[index + 1];
    if (leg.fromUid !== from.uid || leg.toUid !== to.uid ||
        MapTools.dist(from, leg.parts[0].coords[0]) > 2 || MapTools.dist(to, leg.parts.at(-1).coords.at(-1)) > 2 ||
        leg.durationMinutes > Trip.minutes(to.start) - Trip.minutes(from.end)) {
      throw Error('Check the timing and endpoints between ' + from.name + ' and ' + to.name);
    }
  }
}
bundle.revision = data.version = data.metadata.revision = routes.version = revision;
fs.writeFileSync(file, JSON.stringify(bundle) + '\n');
console.log('Updated the Tokyo meal budget and connected both replacement lunches.');
