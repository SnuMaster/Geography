'use strict';
const AIRLINE_BRANDS={
 trinity:{name:'트리니티항공',src:'assets/airlines/trinity.svg'},
 peach:{name:'피치항공',src:'assets/airlines/peach.svg'},
 jal:{name:'JAL 일본항공',src:'assets/airlines/jal.svg'},
 ana:{name:'ANA 전일본공수',src:'assets/airlines/ana.svg'}
};
function airlineFor(part){if(part?.mode!=='flight')return null;const line=part.line||'';return /TW251|트리니티|Trinity/i.test(line)?'trinity':/MM809|피치항공|Peach/i.test(line)?'peach':/\bJAL\b/.test(line)?'jal':/\bANA\b/.test(line)?'ana':null;}
function skylinerLogo(part,extra=''){
 const service=part?.line||part?.throughService||'';if(!['Special.Direct','Keisei.NaritaSkyAccess','Keisei.Main'].includes(part?.lineId)||!/스카이라이너|Skyliner|スカイライナー/i.test(service))return '';
 return '<img class="operator-logo operator-skyliner '+extra+'" src="assets/operators/skyliner.png" alt="스카이라이너 로고" width="91" height="42" decoding="async">';
}
function fujiExcursionLogo(part,extra=''){
 const service=part?.line||part?.throughService||'';
 if((part?.mode&&!['rail','metro'].includes(part.mode))||!['Special.Direct','JR-East.ChuoRapid','Fujikyu.Fujikyu'].includes(part?.lineId)||!/후지회유|富士回遊|FUJI\s*EXCURSION/i.test(service))return '';
 return '<img class="operator-logo operator-fuji-excursion '+extra+'" src="assets/operators/fuji-excursion.svg" alt="후지회유 안내 표식" width="42" height="32" decoding="async">';
}
// Reviewed Revaty planning candidates: Kinu 105 outbound, Kegon 42 inbound.
// The generic Tobu limited-express label is branded only on these exact legs;
// an ordinary train or a named Spacia service must keep its own identity.
function spaciaXLogo(part,extra=''){
 if((part?.mode&&!['rail','metro'].includes(part.mode))||!['Tobu.TobuSkytree','Tobu.Nikko'].includes(part?.lineId))return '';
 const service=[part.line,part.serviceName,part.throughService,...(part.throughParts||[]).map(p=>p.serviceName)].filter(Boolean).join(' ');
 if(!/Spacia\s*X|스페이시아\s*X|スペーシア\s*[XＸ]/i.test(service))return '';
 return '<img class="operator-logo operator-spacia-x '+extra+'" src="assets/operators/spacia-x.svg" alt="스페이시아 X SPACIA X 로고" title="스페이시아 X · 별도 특급권·좌석 확인" width="128" height="38" style="background:#fffdf8;padding:4px;border-radius:4px;object-fit:contain" decoding="async">';
}

function revatyLogo(part,extra=''){
 if((part?.mode&&!['rail','metro'].includes(part.mode))||!['Tobu.TobuSkytree','Tobu.Nikko'].includes(part?.lineId))return '';
 const service=[part.line,part.serviceName,part.throughService].filter(Boolean).join(' ');
 if(/Spacia|스페이시아|スペーシア/i.test(service)||!/리버티|リバティ|Revaty/i.test(service))return '';
 return '<img class="operator-logo operator-revaty '+extra+'" src="assets/operators/revaty.png" alt="리버티 Revaty 로고" title="리버티 · 여행일 운행·좌석 확인" width="84" height="30" decoding="async">';
}
function romancecarLogo(part,extra=''){
 if((part?.mode&&part.mode!=='rail')||!part?.lineId?.startsWith('Odakyu.'))return '';
 if(![part.line,part.serviceName,part.throughService].some(value=>/로망스카|ロマンスカー|Romance\s*car|^えのしま\s*[0-9０-９]+号$/i.test(value||'')))return '';
 return '<img class="operator-logo operator-romancecar '+extra+'" src="assets/operators/romancecar.svg" alt="오다큐 특급 로망스카 마크" width="67" height="24" decoding="async">';
}
function naritaExpressLogo(part,extra=''){
 if((part?.mode&&part.mode!=='rail')||part?.lineId!=='Special.Direct'||!part.airportExpress)return '';
 return '<img class="operator-logo operator-narita-express '+extra+'" src="assets/operators/narita-express.png" alt="나리타 익스프레스 N’EX 로고" width="67" height="28" decoding="async">';
}
function namedTrainLogo(part,extra=''){
 return skylinerLogo(part,extra)||fujiExcursionLogo(part,extra)||spaciaXLogo(part,extra)||revatyLogo(part,extra)||romancecarLogo(part,extra)||naritaExpressLogo(part,extra);
}
function operatorLogo(part,extra=''){
 const service=namedTrainLogo(part,extra);if(service)return service;
 const isUber=part?.mode==='taxi',isKtx=part?.lineId==='KORAIL.GyeongbuHSR'||/KTX/.test(part?.line||''),isShinkansen=part?.lineId==='JR-Central.TokaidoShinkansen';
 if(!isUber&&!isKtx&&!isShinkansen)return '';
 const type=isUber?'uber':isKtx?'ktx':'shinkansen',name=isUber?'Uber':isKtx?'KTX':'신칸센';
 return '<img class="operator-logo operator-'+type+' '+extra+'" src="assets/operators/'+type+'.svg" alt="'+name+' 로고" width="72" height="27" decoding="async">';
}
// Operating company of an ordinary train. Named expresses keep their own service logo.
const RAIL_COMPANIES=[
 [/^JR-East\./,'jr-east','JR 동일본'],[/^TokyoMetro\./,'tokyo-metro','도쿄메트로'],[/^Toei\./,'toei','도에이 교통'],
 [/^Odakyu\./,'odakyu','오다큐'],[/^Keio\./,'keio','게이오'],[/^Enoden\./,'enoden','에노덴'],[/^Tobu\./,'tobu','도부철도']
];
function railCompanyLogo(part,extra=''){
 if(!['rail','metro'].includes(part?.mode))return '';
 const company=RAIL_COMPANIES.find(([match])=>match.test(part.lineId||''));if(!company)return '';
 return `<img class="rail-company-logo company-${company[1]} ${extra}" src="assets/operators/${company[1]}.svg" alt="${company[2]} 로고" title="${company[2]}" decoding="async">`;
}
function greenCarMark(part){return part?.mode==='rail'&&part.greenCar?'<img class="green-car-mark" src="assets/operators/green-car.png" alt="그린샤 마크" title="그린샤" width="24" height="24" decoding="async">':'';}
function ferryLogo(part){return part?.mode==='ferry'&&part.operatorBrand==='seabass'?'<img class="operator-logo operator-seabass" src="assets/operators/seabass.svg" alt="시바스 SEABASS 로고" width="99" height="17" decoding="async">':'';}
function airlineLogo(part,extra=''){const key=airlineFor(part);if(!key)return '';const b=AIRLINE_BRANDS[key];return `<img class="airline-logo airline-${key} ${extra}" src="${b.src}" alt="${b.name} 로고" width="96" height="30" decoding="async">`;}
function travelLogo(part,placement){return airlineLogo(part,'airline-'+placement+'-logo')||busCompanyLogo(part,'bus-'+placement+'-logo');}
// Line letters follow the operators' published station-numbering maps.
// Colors are screen approximations of the line colors, not operator logos.
const RAIL_LINES={
 'Yurikamome.Yurikamome':{code:'U',color:'#0065a6',shape:'circle',markClass:'yurikamome',stationLayout:'filled',source:'https://www.yurikamome.co.jp/station-timetable/u-01.html',sourceCheckedAt:'2026-11-11'},
 'Minatomirai.Minatomirai':{code:'MM',color:'#09357f',shape:'square',markClass:'minatomirai',stationLayout:'filled',source:'https://www.mm21railway.co.jp/global/english/info/pdf/map.pdf',sourceCheckedAt:'2026-11-11'},
 'JR-East.KeihinTohokuNegishi':{code:'JK',color:'#00b2e5',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'JR-East.Ito':{code:'JT',color:'#f68b1e',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'Tobu.TobuSkytree':{code:'TS',color:'#0f6cc3',shape:'rounded',source:'https://www.tobu.co.jp/railway/guide/route_map/',sourceCheckedAt:'2026-11-11'},
 'Tobu.Nikko':{code:'TN',color:'#ffa500',shape:'rounded',source:'https://www.tobu.co.jp/railway/guide/route_map/',sourceCheckedAt:'2026-11-11'},
 'OdakyuHakone.HakoneTozan':{code:'OH',color:'#f15a22',shape:'circle',stationLayout:'outline',source:'https://www.hakonenavi.jp/assets/file/rosen_202603.pdf',sourceCheckedAt:'2026-11-11'},
 'Hakone.Cable':{code:'OH',color:'#f15a22',shape:'rounded',stationShape:'circle',stationLayout:'outline',vehicle:'cable',source:'https://www.hakonenavi.jp/assets/file/rosen_202603.pdf',sourceCheckedAt:'2026-11-11'},
 'Hakone.Ropeway':{code:'OH',color:'#ec6d82',shape:'rounded',stationShape:'circle',stationLayout:'outline',vehicle:'ropeway',source:'https://www.hakonenavi.jp/assets/file/rosen_202603.pdf',sourceCheckedAt:'2026-11-11'},
 'KeioBus.Shibu64':{code:'渋64',color:'#c8102e',shape:'rounded',vehicle:'bus',source:'https://mb.jorudan.co.jp/os/bus/1305/line/33436.html',sourceCheckedAt:'2026-12-23'},
 'TobuBus.Nikko.C':{code:'C',color:'#d96a24',shape:'rounded',vehicle:'bus',source:'https://www.tobu-bus.com/pc/area/nikko/'},
 'TobuBus.Nikko.YK':{code:'YK',color:'#d96a24',shape:'rounded',vehicle:'bus',source:'https://www.tobu-bus.com/pc/area/nikko/'},
 'Atami.FuuaShuttle':{code:'FUUA',color:'#226b8e',shape:'rounded',vehicle:'bus',source:'https://www.atamibayresort.com/access/'},
 'JR-Central.TokaidoShinkansen':{code:'新幹線',color:'#0068b7',shape:'rounded',logo:true},
 'TokyoMonorail.HanedaAirport':{code:'MO',color:'#158ec4',shape:'circle',stationLayout:'outline',source:'https://tokyo-haneda.com/kids/pdf/tokyo_monorail_1day_Pass.pdf'},
 'KORAIL.GyeongbuHSR':{code:'KTX',color:'#0054a6',shape:'square'},
 'TokyoMetro.Ginza':{code:'G',color:'#ff9500',shape:'circle'},
 'TokyoMetro.Marunouchi':{code:'M',color:'#f62e36',shape:'circle'},
 'TokyoMetro.Hibiya':{code:'H',color:'#b5b5ac',shape:'circle'},
 'TokyoMetro.Tozai':{code:'T',color:'#009bbf',shape:'circle'},
 'TokyoMetro.Chiyoda':{code:'C',color:'#00bb85',shape:'circle'},
 'TokyoMetro.Yurakucho':{code:'Y',color:'#c1a470',shape:'circle'},
 'TokyoMetro.Hanzomon':{code:'Z',color:'#8f76d6',shape:'circle'},
 'TokyoMetro.Namboku':{code:'N',color:'#00ac9b',shape:'circle'},
 'TokyoMetro.Fukutoshin':{code:'F',color:'#9c5e31',shape:'circle'},
 'Toei.Asakusa':{code:'A',color:'#e85298',shape:'circle'},
 'Toei.Mita':{code:'I',color:'#0079c2',shape:'circle'},
 'Toei.Shinjuku':{code:'S',color:'#6cbb5a',shape:'circle'},
 'Toei.Oedo':{code:'E',color:'#b6007a',shape:'circle'},
 'JR-East.Yamanote':{code:'JY',color:'#80c342',shape:'square'},
 'JR-East.JobanRapid':{code:'JJ',color:'#00b261',shape:'square'},
 'JR-East.ChuoRapid':{code:'JC',color:'#f15a22',shape:'square'},
 'JR-East.Chuo':{code:'JC',color:'#f15a22',shape:'square'},
 'JR-East.Ome':{code:'JC',color:'#f15a22',shape:'square'},
 'JR-East.ChuoSobuLocal':{code:'JB',color:'#ffd400',shape:'square'},
 'JR-East.Takasaki':{code:'JU',color:'#f68b1e',shape:'square'},
 'JR-East.Tokaido':{code:'JT',color:'#f68b1e',shape:'square'},
 'JR-East.Yokosuka':{code:'JO',color:'#007ac1',shape:'square'},
 'JR-East.SaikyoKawagoe':{code:'JA',color:'#00ac9a',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'JR-East.ShonanShinjuku':{code:'JS',color:'#e21f26',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'JR-East.SobuRapid':{code:'JO',color:'#007ac1',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'JR-East.Keiyo':{code:'JE',color:'#c9252f',shape:'square',source:'https://www.jreast.co.jp/map/'},
 'Seibu.Shinjuku':{code:'SS',color:'#00a6bf',shape:'rounded',source:'https://www.seiburailway.jp/railway/railwaymap/'},
 'Keio.Inokashira':{code:'IN',color:'#024287',shape:'circle',markClass:'keio-inokashira',source:'https://www.keio.co.jp/global/howto/railwaymap/',sourceCheckedAt:'2026-12-10'},
 'Odakyu.Odawara':{code:'OH',color:'#2288cc',shape:'circle',stationLayout:'outline',source:'https://odakyu-global.com/assets/file/routemap.pdf',sourceCheckedAt:'2026-11-11'},
 'Odakyu.Enoshima':{code:'OE',color:'#2288cc',shape:'circle',stationLayout:'outline',source:'https://odakyu-global.com/assets/file/routemap.pdf',sourceCheckedAt:'2026-12-10'},
 'Tokyu.Toyoko':{code:'TY',color:'#da0442',shape:'rounded',stationLayout:'filled',source:'https://www.tokyu.co.jp/railway/ty/',sourceCheckedAt:'2026-12-23'},
 'Tokyu.Setagaya':{code:'SG',color:'#fcc800',shape:'rounded',stationLayout:'filled',stationInk:'#111',markClass:'tokyu-setagaya',source:'https://www.tokyu.co.jp/railway/sg/',sourceCheckedAt:'2026-12-10'},
 'Tobu.Tojo':{code:'TJ',color:'#2d438c',shape:'rounded',markClass:'tobu-tojo',source:'https://www.tobu.co.jp/railway/guide/line/tojo_line.html'},
 'Enoden.Enoden':{code:'EN',color:'#009b6b',shape:'rounded',source:'https://www.enoden.co.jp/train/station/'},
 'Fujikyu.Fujikyu':{code:'FJ',color:'#0068b7',shape:'rounded',source:'https://www.fujikyu-railway.jp/station/'},
 'Keisei.NaritaSkyAccess':{code:'KS',color:'#ff8620',shape:'rounded',source:'https://www.keisei.co.jp/keisei/tetudou/skyliner/jp/traffic/index.php'},
 'Keisei.Main':{code:'KS',color:'#005aaa',shape:'rounded',source:'https://www.keisei.co.jp/keisei/tetudou/skyliner/jp/traffic/index.php'}
};
Object.assign(RAIL_LINES,{"West.M": {"code": "M", "color": "#e5171f", "shape": "circle"}, "West.T": {"code": "T", "color": "#522886", "shape": "circle"}, "West.K": {"code": "K", "color": "#814721", "shape": "circle"}, "West.O": {"code": "O", "color": "#e80000", "shape": "square"}, "West.A": {"code": "A", "color": "#0072bc", "shape": "square"}, "West.D": {"code": "D", "color": "#a56750", "shape": "square"}, "West.E": {"code": "E", "color": "#878ddc", "shape": "square"}, "West.KH": {"code": "KH", "color": "#1d7b3b", "shape": "rounded"}, "West.HS": {"code": "HS", "color": "#1f64aa", "shape": "rounded"}, "West.KN-Namba": {"code": "A", "color": "#d51c2f", "shape": "rounded"}, "West.KN-Osaka": {"code": "A", "color": "#d51c2f", "shape": "rounded"}, "West.KN-Nara": {"code": "A", "color": "#d51c2f", "shape": "rounded"}, "West.HK-Arashi": {"code": "HK", "color": "#009944", "shape": "rounded"}, "West.HK-Kyoto": {"code": "HK", "color": "#009944", "shape": "rounded"}, "West.HK-Takara": {"code": "HK", "color": "#009944", "shape": "rounded"}, "West.FK": {"code": "K", "color": "#ee7d00", "shape": "circle"}, "West.FN": {"code": "N", "color": "#008b5a", "shape": "circle"}});
// Station numbers checked against the operators' station lists on 2026-11-05.
// https://www.tokyometro.jp/station/line_hibiya/index.html (also line_ginza, line_namboku)
// https://www.kotsu.metro.tokyo.jp/subway/timetable/index.html
// A number belongs to a station on a specific line, never to the whole station complex.
const METRO_STATION_NUMBERS={
 'TokyoMetro.Hibiya':[['H18','우에노','上野'],['H19','이리야','入谷'],['H09','긴자','銀座'],['H16','아키하바라','秋葉原'],['H17','나카오카치마치','仲御徒町'],['H15','고덴마초','小伝馬町'],['H22','기타센주','北千住'],['H01','나카메구로','中目黒'],['H04','롯폰기','六本木']],
 'TokyoMetro.Ginza':[['G09','긴자','銀座'],['G08','신바시','新橋'],['G01','시부야','渋谷'],['G16','우에노','上野']],
 'TokyoMetro.Namboku':[['N11','고라쿠엔','後楽園'],['N01','메구로','目黒']],
 'TokyoMetro.Chiyoda':[['C11','오테마치','大手町'],['C12','신오차노미즈','新御茶ノ水'],['C14','네즈','根津']],
 'Toei.Shinjuku':[['S07','오가와마치','小川町'],['S06','진보초','神保町'],['S09','바쿠로요코야마','馬喰横山'],['S11','모리시타','森下'],['S21','모토야와타','本八幡']],
 'Toei.Asakusa':[['A15','히가시니혼바시','東日本橋'],['A17','구라마에','蔵前'],['A16','아사쿠사바시','浅草橋']],
 'Toei.Oedo':[['E09','우에노오카치마치','上野御徒町'],['E11','구라마에','蔵前'],['E12','료고쿠','両国'],['E13','모리시타','森下'],['E16','쓰키시마','月島'],['E18','쓰키지시조','築地市場'],['E19','시오도메','汐留'],['E20','다이몬','大門'],['E23','롯폰기','六本木'],['E27','신주쿠','新宿'],['E29','니시신주쿠 고초메','西新宿五丁目'],['E07','가스가','春日']]
};
function metroStationCode(part){
 if(!/^(TokyoMetro|Toei)\./.test(part?.lineId||''))return null;
 return railStationNumber(part).code;
}
// Additional active rail endpoints, checked 2026-11-06 against operator station lists.
// JR: https://www.jreast.co.jp/estation/ and https://www.jreast.co.jp/press/2018/yokohama/181122_y02.pdf
// https://www.toshiseibi.metro.tokyo.lg.jp/bunyabetsu/machizukuri/bfree/pdf/tetsudo_bf_hd_jr06.pdf
// https://www.yurikamome.co.jp/ ; https://www.hakonenavi.jp/transportation/station/
// https://www.mm21railway.co.jp/global/english/info/pdf/map.pdf ; https://www.tobu.co.jp/kr/service/station/
// https://www.keio.co.jp/assets/pdf/global/routes/stations/shibuya/k55_shibuya.pdf
const RAIL_STATION_NUMBERS={...METRO_STATION_NUMBERS,
 'Yurikamome.Yurikamome':[['U01','신바시','新橋'],['U02','시오도메','汐留'],['U06','오다이바카이힌코엔','お台場海浜公園'],['U07','다이바','台場'],['U08','도쿄국제크루즈터미널','東京国際クルーズターミナル'],['U14','시조마에','市場前']],
 'Tokyu.Toyoko':[['TY01','시부야','渋谷'],['TY21','요코하마','横浜']],
 'Minatomirai.Minatomirai':[['MM01','요코하마','横浜'],['MM04','바샤미치','馬車道'],['MM06','모토마치·주카가이','元町・中華街']],
 'JR-East.Yamanote':[['JY03','아키하바라','秋葉原'],['JY05','우에노','上野'],['JY29','신바시','新橋'],['JY13','이케부쿠로','池袋'],['JY17','신주쿠','新宿'],['JY19','하라주쿠','原宿'],['JY20','시부야','渋谷']],
 'JR-East.Tokaido':[['JT05','요코하마','横浜']],
 'JR-East.KeihinTohokuNegishi':[['JK10','간나이','関内'],['JK11','사쿠라기초','桜木町'],['JK12','요코하마','横浜']],
 'JR-East.ChuoSobuLocal':[['JB02','기치조지','吉祥寺'],['JB10','신주쿠','新宿'],['JB17','스이도바시','水道橋'],['JB19','아키하바라','秋葉原'],['JB21','료고쿠','両国']],
 'JR-East.ChuoRapid':[['JC01','도쿄','東京'],['JC05','신주쿠','新宿'],['JC11','기치조지','吉祥寺'],['JC32','오쓰키','大月']],
 'JR-East.ShonanShinjuku':[['JS19','시부야','渋谷'],['JS13','요코하마','横浜'],['JS20','신주쿠','新宿']],
 'JR-East.Yokosuka':[['JO19','도쿄','東京']],
 'JR-East.Ito':[['JT21','아타미','熱海'],['JT22','기노미야','来宮']],
 'Keio.Inokashira':[['IN01','시부야','渋谷'],['IN04','이케노우에','池ノ上'],['IN16','이노카시라코엔','井の頭公園'],['IN05','시모키타자와','下北沢'],['IN17','기치조지','吉祥寺']],
 'Fujikyu.Fujikyu':[['FJ01','오쓰키','大月'],['FJ18','가와구치코','河口湖']],
 'Keisei.Main':[['KS01','게이세이 우에노','京成上野'],['KS10','게이세이타카사고','京成高砂'],['KS41','나리타공항 제2 ·제3 터미널','空港第2ビル']],
 'Keisei.NaritaSkyAccess':[['KS10','게이세이타카사고','京成高砂'],['KS41','나리타공항 제2 ·제3 터미널','空港第2ビル']],
 'TokyoMonorail.HanedaAirport':[['MO01','모노레일 하마마쓰초','モノレール浜松町'],['MO08','하네다공항 제3터미널','羽田空港第3ターミナル'],['MO10','하네다 공항 제1 터미널','羽田空港第1ターミナル']],
 'Tobu.Tojo':[['TJ01','이케부쿠로','池袋'],['TJ21','가와고에','川越']],
 'Odakyu.Odawara':[['OH47','오다와라','小田原']],
 'OdakyuHakone.HakoneTozan':[['OH47','오다와라','小田原'],['OH51','하코네유모토','箱根湯本'],['OH57','고라','強羅']],
 'Hakone.Ropeway':[['OH62','소운잔','早雲山'],['OH63','오와쿠다니','大涌谷']],
 'Hakone.Cable':[['OH57','고라','強羅'],['OH62','소운잔','早雲山']],
 'Enoden.Enoden':[['EN12','하세','長谷'],['EN15','가마쿠라','鎌倉']],
 'Tobu.TobuSkytree':[['TS09','기타센주','北千住'],['TS30','도부도부쓰코엔','東武動物公園']],
 'Tobu.Nikko':[['TN25','도부닛코','東武日光']]
};
// Additional endpoints verified against the operator maps and station guides.
// https://www.tokyometro.jp/station/line_marunouchi/index.html
// https://www.kotsu.metro.tokyo.jp/subway/mita/
// https://www.jreast.co.jp/map/
for(const [id,rows]of Object.entries({
 'TokyoMetro.Hibiya':[['H08','히비야','日比谷'],['H10','히가시긴자','東銀座'],['H11','쓰키지','築地'],['H14','닌교초','人形町']],
 'TokyoMetro.Ginza':[['G14','스에히로초','末広町'],['G15','우에노히로코지','上野広小路'],['G19','아사쿠사','浅草']],
 'TokyoMetro.Fukutoshin':[['F13','신주쿠산초메','新宿三丁目'],['F15','메이지진구마에','明治神宮前〈原宿〉'],['F16','시부야','渋谷']],
 'TokyoMetro.Marunouchi':[['M06','나카노사카우에','中野坂上'],['M08','신주쿠','新宿'],['M09','신주쿠산초메','新宿三丁目'],['M10','신주쿠교엔마에','新宿御苑前'],['M15','가스미가세키','霞ケ関'],['M17','도쿄','東京'],['M22','고라쿠엔','後楽園']],
 'TokyoMetro.Yurakucho':[['Y20','신토미초','新富町'],['Y21','쓰키시마','月島'],['Y22','도요스','豊洲']],
 'Toei.Mita':[['I01','메구로','目黒'],['I05','시바코엔','芝公園'],['I06','오나리몬','御成門'],['I07','우치사이와이초','内幸町'],['I08','히비야','日比谷'],['I09','오테마치','大手町'],['I10','진보초','神保町'],['I11','스이도바시','水道橋'],['I12','가스가','春日']],
 'Toei.Oedo':[['E30','나카노사카우에','中野坂上'],['E01','신주쿠니시구치','新宿西口'],['E24','아오야마잇초메','青山一丁目'],['E31','히가시나카노','東中野'],['E28','도초마에','都庁前']],
 'Toei.Shinjuku':[['S01','신주쿠','新宿'],['S02','신주쿠산초메','新宿三丁目'],['S05','구단시타','九段下'],['S08','이와모토초','岩本町']],
 'Toei.Asakusa':[['A14','닌교초','人形町']],
 'Yurikamome.Yurikamome':[['U16','도요스','豊洲']],
 'Tobu.Tojo':[['TJ22','가와고에시','川越市']],
 'Tobu.TobuSkytree':[['TS01','아사쿠사','浅草'],['TS27','가스카베','春日部']],
 'Tobu.Nikko':[['TN23','시모이마이치','下今市']],
 'Odakyu.Odawara':[['OH07','시모키타자와','下北沢'],['OH10','고토쿠지','豪徳寺'],['OH01','신주쿠','新宿']],
 'Odakyu.Enoshima':[['OE16','가타세에노시마','片瀬江ノ島']],
 'Tokyu.Setagaya':[['SG07','미야노사카','宮の坂'],['SG08','야마시타','山下']],
 'JR-East.Yamanote':[['JY01','도쿄','東京'],['JY07','닛포리','日暮里'],['JY28','하마마쓰초','浜松町'],['JY02','간다','神田'],['JY06','우구이스다니','鶯谷'],['JY18','요요기','代々木'],['JY25','시나가와','品川']],
 'JR-East.KeihinTohokuNegishi':[['JK23','하마마쓰초','浜松町'],['JK30','우에노','上野'],['JK31','우구이스다니','鶯谷'],['JK26','도쿄','東京'],['JK28','아키하바라','秋葉原'],['JK24','신바시','新橋'],['JK27','간다','神田']],
 'JR-East.JobanRapid':[['JJ02','닛포리','日暮里'],['JJ05','기타센주','北千住']],
 'JR-East.ChuoRapid':[['JC02','간다','神田'],['JC04','요쓰야','四ツ谷']],
 'TokyoMetro.Hanzomon':[['Z01','시부야','渋谷'],['Z02','오모테산도','表参道'],['Z03','아오야마잇초메','青山一丁目'],['Z06','구단시타','九段下']],
 'JR-East.ChuoSobuLocal':[['JB08','히가시나카노','東中野'],['JB14','요쓰야','四ツ谷'],['JB28','모토야와타','本八幡']],
 'JR-East.SobuRapid':[['JO19','도쿄','東京'],['JO21','바쿠로초','馬喰町'],['JO36','나리타공항 제2·3터미널','空港第2ビル']],
 'JR-East.Yokosuka':[['JO09','오후나','大船']],
 'JR-East.SaikyoKawagoe':[['JA10','시부야','渋谷'],['JA11','신주쿠','新宿'],['JA12','이케부쿠로','池袋']],
 'JR-East.Tokaido':[['JT03','시나가와','品川'],['JT07','오후나','大船']],
 'JR-East.Ome':[['JC55','하이지마','拝島'],['JC56','우시하마','牛浜']],
 'Enoden.Enoden':[['EN06','에노시마','江ノ島'],['EN09','시치리가하마','七里ヶ浜'],['EN08','가마쿠라고교앞','鎌倉高校前'],['EN13','유이가하마','由比ヶ浜']],
 'JR-East.Yokosuka':[['JO07','가마쿠라','鎌倉']]
}))RAIL_STATION_NUMBERS[id]=[...(RAIL_STATION_NUMBERS[id]||[]),...rows];
// JR East official station-number layout and major-station abbreviations:
// https://www.jreast.co.jp/press/2016/20160402.pdf (pages 1 and 3), checked 2026-11-10.
const JR_STATION_SHORT_CODES=[['TYO','도쿄','東京'],['KND','간다','神田'],['AKB','아키하바라','秋葉原'],['UEN','우에노','上野'],['NPR','닛포리','日暮里'],['IKB','이케부쿠로','池袋'],['SJK','신주쿠','新宿'],['SBY','시부야','渋谷'],['EBS','에비스','恵比寿'],['OSK','오사키','大崎'],['SGW','시나가와','品川'],['HMC','하마마쓰초','浜松町'],['SMB','신바시','新橋'],['ABN','아카바네','赤羽'],['URW','우라와','浦和'],['OMY','오미야','大宮'],['OFN','오후나','大船'],['TTK','도쓰카','戸塚'],['YHM','요코하마','横浜'],['MKG','무사시코스기','武蔵小杉']];
function jrStationAbbreviation(part,side='from'){
 const station=stationSignNames(part[side],part[side+'Ja']);
 return JR_STATION_SHORT_CODES.find(([,name,ja])=>sameStationSign(station,stationSignNames(name,ja)))?.[0]||null;
}
const stationSignText=value=>String(value||'').normalize('NFKC').replace(/\s*\([^)]*\)/g,'').trim().replace(/\s*[역駅]$/,'');
const stationSignNames=(name,ja)=>({name:stationSignText(name),ja:stationSignText(ja)});
const sameStationSign=(a,b)=>a.ja&&b.ja?a.ja===b.ja:!!a.name&&a.name===b.name;
function stationSignLines(part,side){
 const edge=side==='to'?part.throughParts?.at(-1):part.throughParts?.[0],lineId=part[side+'StationLineId']||edge?.lineId||part.lineId;
 // Several services share the direct-service ID. Each keeps its own operators and line numbers.
 if(lineId==='Special.Direct'){
  if(part.airportExpress)return ['JR-East.SobuRapid','JR-East.ShonanShinjuku'];
  if(fujiExcursionLogo(part))return ['JR-East.ChuoRapid','Fujikyu.Fujikyu'];
  if(skylinerLogo(part))return ['Keisei.Main','Keisei.NaritaSkyAccess'];
  return [];
 }
 // A mapped Nikko express segment can include stations on the SkyTree line.
 return lineId==='Tobu.Nikko'?[lineId,'Tobu.TobuSkytree']:[lineId];
}
function railStationNumber(part,side='from'){
 const lines=stationSignLines(part,side),station=stationSignNames(part[side],part[side+'Ja']);
 for(const lineId of lines){
  const verified=RAIL_STATION_NUMBERS[lineId]?.find(([,name,ja])=>sameStationSign(station,stationSignNames(name,ja)));
  if(verified)return {code:verified[0],lineId};
 }
 const withCode=(code,candidates)=>{
  if(typeof code!=='string'||!/^[A-Z]{1,3}\d{2}$/.test(code))return null;
  const prefix=code.slice(0,-2),lineId=candidates.find(id=>RAIL_LINES[id]?.code===prefix);
  return lineId?{code,lineId}:null;
 };
 const explicit=withCode(part[side+'Code'],lines);
 if(explicit)return explicit;
 if(!lines.length||(!station.name&&!station.ja))return {code:null,lineId:lines[0]||part.lineId};
 for(const profile of Object.values(globalThis.RailDepartureProfiles?.profiles||{}))for(const endpoint of ['from','to']){
  const compatible=stationSignLines(profile,endpoint).filter(id=>lines.includes(id));
  if(!compatible.length||!sameStationSign(station,stationSignNames(profile[endpoint],profile[endpoint+'Ja'])))continue;
  const sign=withCode(profile[endpoint+'Code'],compatible);
  if(sign)return sign;
 }
 return {code:null,lineId:lines[0]||part.lineId};
}
function railLineBadge(part,extra=''){
 return railBadge({...part,from:'',fromJa:'',fromCode:undefined,mapSymbolCode:part.mapSymbolCode||(part.throughParts?.length&&part.line?.startsWith('JR ')?'JR':undefined)},extra);
}
const railSectionCache=new WeakMap();
let railHoverCard=null,railSymbolKeys=new Set(),railSymbolGroups=new Map();
function railInfo(part){return RAIL_LINES[part.lineId]||(skylinerLogo(part)?{code:'Skyliner',color:MODE.rail.color,shape:'rounded',logo:true}:part.lineId==='Special.Direct'&&/후지/.test(part.line||'')?{code:'富士回遊',color:'#276bad',shape:'rounded',markClass:'fuji-service',source:'https://www.jreast.co.jp/multi/traininformation/fuji_excursion/'}:part.lineId==='Special.Direct'&&part.airportExpress?{code:'N’EX',color:'#c7102d',shape:'rounded',source:'https://www.jreast.co.jp/multi/en/nex/'}:part.mode==='bus'?{code:/레드라인|Red Line/i.test(part.line||'')?'RED':'BUS',color:/레드라인|Red Line/i.test(part.line||'')?'#c83d3d':'#477b95',shape:'rounded',vehicle:'bus'}:null);}
function busCompanyFor(part){
 if(part?.mode!=='bus')return null;
 if(part.operatorBrand==='kyungbuk-express')return {id:'kyungbuk-express',name:'경북고속',src:'assets/operators/kyungbuk-express.png'};
 if(part.operatorBrand==='airport-limousine')return {id:'airport-limousine',name:'도쿄공항교통(東京空港交通)',src:'assets/operators/airport-limousine-ja.svg'};
 if(part.lineId?.startsWith('TobuBus.Nikko.'))return {id:'tobu-bus',name:'도부 버스',src:'assets/operators/tobu-bus.svg'};
 if(['FujikyuBus.KawaguchikoRed','Fujikyu.Kawaguchiko.Red'].includes(part.lineId)||part.line==='가와구치코 관광버스 레드라인')return {id:'fujikyu-bus',name:'후지큐 버스',src:'assets/operators/fujikyu-bus.png'};
 return null;
}
function busCompanyLogo(part,extra=''){const b=busCompanyFor(part);return b?`<img class="bus-company-logo operator-${b.id} ${extra}" src="${b.src}" alt="${b.name} 로고" width="88" height="22" decoding="async">`:'';}
const TRANSIT_VEHICLES={bus:'<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 10h16M8 18v3m8-3v3M8 14h.01M16 14h.01"/>',cable:'<path d="m3 20 18-8M5 14V5h11l4 3v8M5 10h14M10 5v11M3 23l18-8"/>',ropeway:'<path d="M2 3h20M12 3v5M5 11l3-3h8l3 3v10H5zM5 15h14M12 8v13"/>'};
function transitVehicleBadge(part,info,extra=''){return `<span class="rail-symbol transit-vehicle ${info.shape} vehicle-${info.vehicle} ${extra}" style="--rail-color:${info.color}" role="img" aria-label="${esc((info.vehicle==='bus'?'버스':info.vehicle==='cable'?'케이블카':'로프웨이')+' · '+part.line)}" title="${esc(part.line)}"><svg viewBox="0 0 24 24" aria-hidden="true">${TRANSIT_VEHICLES[info.vehicle]}</svg><small>${esc(info.code)}</small></span>`;}
const isPedestrianPart=part=>part.mode==='walk'||part.mode==='transfer';
function isReferenceConnection(part){return isPedestrianPart(part)&&(part.geometryAccuracy==='schematic'||/개략|대표.*연결|미확인/.test(part.geometrySource||''));}
function hasRouteLine(part){
 const coords=part.coords;if(!coords||coords.length<2)return false;
 return coords.some(([lat,lng])=>lat!==coords[0][0]||lng!==coords[0][1]);
}
function pedestrianStep(leg,part){
 const index=leg.parts.indexOf(part),previous=leg.parts[index-1],next=leg.parts[index+1];
 const from=part.from||part.fromJa||previous?.to||previous?.toJa||(index===0?leg.from:'연결 출발 지점');
 const to=part.to||part.toJa||next?.from||next?.fromJa||(index===leg.parts.length-1?leg.to:'연결 도착 지점');
 const title=part.mode==='transfer'?'환승·출입구 연결':'도보';
 const distance=part.distanceM??part.lengthM;
 const notes=[Number.isFinite(distance)?distanceText(distance):null,part.durationMinutes>0?`약 ${part.durationMinutes}분`:null,isReferenceConnection(part)?'참고 연결':null].filter(Boolean).join(' · ');
 return {title,from,to,notes};
}
// Both strokes must share the same dash pattern: a solid casing turns a
// schematic connection into an apparently confirmed railway on the map.
function routeLineStyles(part,{overview=false,local=false,night=false}={}){
 const schematic=part.geometryAccuracy==='schematic'||isReferenceConnection(part),color=railInfo(part)?.color||(part.mode==='transfer'?'#68796e':(MODE[part.mode]||MODE.rail).color);
 const dashArray=null;
 const weight=schematic?2:overview?(local?4:3):4.5,opacity=schematic?.6:night?.6:1;
 return {line:{color,weight,opacity,lineCap:'round',lineJoin:'round',dashArray},casing:{color:'#fffdf8',weight:weight+3,opacity:schematic?.45:.9,dashArray,lineCap:'round',lineJoin:'round',interactive:false}};
}
function railBadge(part,extra=''){
 const service=namedTrainLogo(part,extra);if(service)return service;
 const info=railInfo(part);if(!info)return operatorLogo(part)||icon((MODE[part.mode]||MODE.rail).icon);
 if(info.vehicle){const vehicle=transitVehicleBadge(part,info,extra),brand=busCompanyLogo(part);return brand?`<span class="bus-company-badge">${brand}${vehicle}</span>`:vehicle;}
 if(info.code==='KTX'||info.logo)return operatorLogo(part,extra);const stationCode=metroStationCode(part),code=part.mapSymbolCode||stationCode||info.code;return `<span class="rail-symbol ${info.shape} ${info.markClass||''} ${stationCode?'metro-station-symbol':''} ${extra}" style="--rail-color:${info.color}" role="img" aria-label="${esc(code+' · '+part.line+(stationCode?' · 출발역 '+part.from:''))}" title="${esc(code+' · '+part.line+(stationCode?' · 출발역 '+part.from:''))}">${esc(code)}${info.colorUnknown?'<small class="line-color-unknown">노선색 미확인</small>':''}</span>`;
}
function railPathLength(coords){let total=0;for(let i=1;i<coords.length;i++)total+=L.latLng(coords[i-1]).distanceTo(L.latLng(coords[i]));return Math.round(total);}
function splitRailService(part){
 if(part.lineId!=='Special.Direct')return [part];
 if(railSectionCache.has(part))return railSectionCache.get(part);
 const fuji=part.line.includes('후지'),airport=part.line.includes('스카이라이너');
 if(!fuji&&!airport)return [part];
 const junction=fuji?[35.6129342,138.942183]:[35.75076,139.86726];
 let cut=1,best=Infinity;part.coords.forEach((p,i)=>{const d=L.latLng(p).distanceTo(L.latLng(junction));if(d<best){best=d;cut=i;}});
 const outbound=fuji?part.from.includes('신주쿠'):part.from.includes('나리타');
 let sections=fuji?[
   {lineId:'JR-East.ChuoRapid',line:'JR 주오선 · 후지회유',from:'신주쿠',to:'오쓰키',fromJa:'新宿',toJa:'大月'},
   {lineId:'Fujikyu.Fujikyu',line:'후지급행선 · 후지회유',from:'오쓰키',to:'가와구치코',fromJa:'大月',toJa:'河口湖'}
 ]:[
   {lineId:'Keisei.NaritaSkyAccess',line:'나리타 스카이액세스 · 스카이라이너',from:outbound?part.from:part.to,to:'게이세이타카사고',fromJa:outbound?part.fromJa:part.toJa,toJa:'京成高砂'},
   {lineId:'Keisei.Main',line:'게이세이 본선 · 스카이라이너',from:'게이세이타카사고',to:outbound?part.to:part.from,fromJa:'京成高砂',toJa:outbound?part.toJa:part.fromJa}
 ];
 if(!outbound)sections=sections.reverse().map(s=>({...s,from:s.to,to:s.from,fromJa:s.toJa,toJa:s.fromJa}));
 const result=sections.map((s,i)=>{const coords=i===0?part.coords.slice(0,cut+1):part.coords.slice(cut);return {...part,...s,coords,distanceM:railPathLength(coords),throughService:part.line};});
 railSectionCache.set(part,result);return result;
}
function railParts(leg){return leg.parts.flatMap(splitRailService);}
function movementPartsHtml(leg){
 return `<section class="movement-parts"><h3>이동 순서</h3><ol class="route-part-list">${movementPartGroups(leg.parts).map(group=>{
  const [part]=group,last=group.at(-1);
  const distance=group.every(p=>Number.isFinite(p.distanceM))?distanceText(group.reduce((sum,p)=>sum+p.distanceM,0)):'';
  const step=isPedestrianPart(part)?pedestrianStep(leg,part):{title:movementServiceName(leg,group),from:part.from,to:last.to,notes:[group.length>1?'직통':null,distance].filter(Boolean).join(' · ')};
  const endpoints=[...new Set([step.from,step.to].filter(Boolean))].map(value=>stationLabel(value)).join(' → ');
  return `<li data-movement-part="${esc(part.mode)}">${railBadge(part)}<div><b>${esc(step.title)}</b><span>${esc(endpoints)}</span>${step.notes?`<small>${esc(step.notes)}</small>`:''}</div></li>`;
 }).join('')}</ol></section>`;
}
function isThroughRailContinuation(first,next){
 return ['rail','metro'].includes(first?.mode)&&['rail','metro'].includes(next?.mode)&&first.throughService&&
  first.throughService===next.throughService&&first.serviceName===next.serviceName&&first.to===next.from;
}
function movementPartGroups(parts){
 const groups=[];
 for(const part of parts){
  const last=groups.at(-1);
  if(isThroughRailContinuation(last?.at(-1),part))last.push(part);
  else groups.push([part]);
 }
 return groups;
}
// Keep each line's geometry and group the map symbols of contiguous through rides.
function railMapParts(leg){
 const original=window.TripPersonal?.displayParts(leg)||leg?.parts||[],parts=original.slice();
 const profiles=Object.values(globalThis.RailDepartureProfiles?.profiles||{}).filter(p=>p.throughParts?.length>1);
 for(let i=0;i<parts.length;i++){
  const profile=profiles.find(p=>p.throughParts.every((m,j)=>{const q=original[i+j];return q&&m.lineId===q.lineId&&m.from===q.from&&m.to===q.to&&(!m.line||m.line===q.line);}));
  let end=i+1;
  if(profile)end=i+profile.throughParts.length;
  else while(isThroughRailContinuation(original[end-1],original[end]))end++;
  const run=original.slice(i,end);
  if(run.length<2)continue;
  if(run.some(p=>!['rail','metro'].includes(p.mode)||!p.coords?.length||p.geometryAccuracy==='schematic'))continue;
  if(run.slice(1).some((p,j)=>{const end=run[j].coords.at(-1);return end[0]!==p.coords[0][0]||end[1]!==p.coords[0][1];}))continue;
  const coords=run.flatMap((p,j)=>j?p.coords.slice(1):p.coords),first=run[0],last=run.at(-1);
  const {from,to,fromJa,toJa,line}=profile||{from:first.from,to:last.to,fromJa:first.fromJa,toJa:last.toJa,line:first.serviceName||first.line};
  parts[i]={...first,mapSymbol:{...first,from,to,fromJa,toJa,line,coords,distanceM:run.reduce((n,p)=>n+p.distanceM,0),throughService:line,mapSymbolCode:line.startsWith('JR ')?'JR':null,mapSymbolKey:run.map(p=>p.lineId).sort().join('+')+'|'+[from,to].sort().join('~')}};
  for(let j=1;j<run.length;j++)parts[i+j]={...run[j],suppressSymbol:true};i+=run.length-1;
 }
 return parts;
}
function railMapDrawParts(leg){
 return railMapParts(leg).flatMap(part=>{
  const sections=splitRailService(part);
  if(sections.length===1||sections.some(section=>section.coords.length<2))return [part];
  return sections.map((section,index)=>index===0?{...section,mapSymbol:part}:{...section,suppressSymbol:true});
 });
}

// A movement is the itinerary's complete stop-to-stop selection. Line/operator
// boundaries still belong to the real timetable and transfer list, not to hit targets.
function movementMapPlan(leg){
 const parts=railMapDrawParts(leg).filter(hasRouteLine);
 const motor=parts.filter(p=>['rail','metro','bus','taxi','flight','ferry'].includes(p.mode));
 const dominant=motor.slice().sort((a,b)=>(b.distanceM||0)-(a.distanceM||0)||String(a.lineId||a.mode).localeCompare(String(b.lineId||b.mode)))[0]||parts[0];
 const color=dominant?routeLineStyles(dominant).line.color:MODE.walk.color;
 const boardings=motor.filter(part=>!part.suppressSymbol).length;
 return {parts,color,boardings,hover:{...(dominant||{}),movement:true,line:leg.summary,from:leg.from,to:leg.to,distanceM:leg.distanceM,boardings}};
}
function highlightMapMovement(leg,active){
 for(const visual of routeVisuals){
  if(visual.role!=='movement-line'||visual.day!==leg.dayNumber||visual.variant!==leg.variant||visual.index!==leg.legIndex)continue;
  visual.layer.setStyle(active?{weight:7,opacity:1}:visual.baseStyle);
 }
}
function drawMapMovement(leg,{overview=false,local=false,symbols=true,index=leg.legIndex}={}){
 const plan=movementMapPlan(leg),lines=[];
 for(const part of plan.parts){
  const strokes=routeLineStyles(part,{overview,local,night:!overview&&state.night});
  routeVisual(L.polyline(part.coords,strokes.casing).addTo(routeLayer),leg,index,part.mode);
  const style={...strokes.line,interactive:false,className:'movement-mode-'+part.mode},line=routeVisual(L.polyline(part.coords,style).addTo(routeLayer),leg,index,part.mode);
  const visual=routeVisuals.at(-1);Object.assign(visual,{role:'movement-line',baseStyle:{...style}});
  lines.push({line,index,color:style.color});
  if(symbols)addRailMapSymbol(part,leg);
 }
 if(!plan.parts.length)return lines;
 // MultiPolyline retains every geometry and gap: never draw a straight bridge
 // across a real transfer or an unknown connector just to make one hit target.
 const hit=routeVisual(L.polyline(plan.parts.map(p=>p.coords),{color:plan.color,weight:18,opacity:0,interactive:true,bubblingMouseEvents:false}).addTo(routeLayer),leg,index);
 const visual=routeVisuals.at(-1);visual.role='movement-hit';
 hit.bindPopup(()=>overviewLegHtml(leg,null),symbolOptions(leg));
 hit.on('mouseover',e=>{highlightMapMovement(leg,true);showRailHover(e,leg,plan.hover);});
 hit.on('mousemove',positionRailHover);
 hit.on('mouseout',()=>{hideRailHover();highlightMapMovement(leg,false);});
 hit.on('click',()=>{hideRailHover();selectMapMovement(leg,index);});
 return lines;
}
function selectMapMovement(leg,index=leg.legIndex){
 if(state.view==='overview'){
  const day=state.data.days.find(item=>item.n===leg.dayNumber);
  const variant=day?.variants.find(item=>item.id===leg.variant);
  if(!variant)return;
  overviewFocus=day.n;
  focusedLegs.set(day.n+'-'+variant.id,index);
  renderOverviewPreview({day,variant});
  applyRouteFocus();
 }else setFocusedLeg(index);
 window.RouteNavigation?.showSelectedGoogleRoute();
}


function busTimetableHtml(schedule){
 if(!schedule)return '';
 const journeys=trips=>'<ol>'+trips.map(([depart,arrive])=>'<li><b>'+esc(depart)+' → '+esc(arrive)+'</b></li>').join('')+'</ol>';
 return '<section class="bus-timetable"><h4>버스 출발 → 도착</h4>'+journeys(schedule.trips)+(schedule.skip?'<p><b>'+esc(schedule.skip.label)+'</b></p>'+journeys(schedule.skip.trips):'')+(schedule.period?'<p class="geometry-note">동절기 '+esc(schedule.period)+'</p>':'')+'<a href="'+esc(schedule.source)+'" target="_blank" rel="noopener noreferrer">공식 시간표 ↗</a></section>';
}

function busRouteDetails(leg){
 const b=leg.busRoute;if(!b)return '';
 return '<section class="bus-boarding-info"><h3>버스 승하차</h3><p><b>'+esc(b.boarding.name)+'</b> → <b>'+esc(b.alighting.name)+'</b></p><p>승차 정류장까지 도보 '+b.accessMinutes+'분 · 하차 후 도보 '+b.egressMinutes+'분 · 대기 여유 '+b.waitMinutes+'분</p>'+busTimetableHtml(leg.busTimetable)+'<details><summary>경유 정류장 '+b.stops.length+'곳</summary><ol>'+b.stops.map(s=>'<li>'+esc(s.name)+'</li>').join('')+'</ol></details><p class="geometry-note">'+esc(b.geometryBasis)+' · 확인 '+esc(b.checkedAt)+'</p>'+(b.winterTimetable?'<p class="geometry-note">동절기 운행 '+esc(b.winterTimetable.from)+'~'+esc(b.winterTimetable.through)+'</p>':'<p class="geometry-note">공개 정류장 자료 기준 · 여행일 운행·시각은 공식 안내에서 재확인</p>')+'<div class="popup-links">'+b.sources.filter(s=>/^https:\/\//.test(s)).slice(0,2).map((s,i)=>'<a href="'+esc(s)+'" target="_blank" rel="noopener noreferrer">'+(i?'정류장·자료':'노선 안내')+' ↗</a>').join('')+'</div></section>';
}

function plannedRailOrder(day,leg,rides=leg.parts.filter(p=>['rail','metro'].includes(p.mode))){
 const station=value=>String(value||'').normalize('NFKC').replace(/\s*[역駅]$/,'').trim();
 return day?.railOrders?.find(order=>order.date===day.date&&order.leg===leg.legIndex&&
  rides.some((ride,index)=>station(ride.from)===station(order.departure.station)&&rides.slice(index).some(part=>station(part.to)===station(order.arrival.station))));
}
function movementServiceName(leg,group,day=state.data?.days.find(d=>d.n===leg.dayNumber)){
 const [first]=group;
 const order=['rail','metro'].includes(first.mode)?plannedRailOrder(day,leg,group):null;
 return order?.service||(group.length>1&&first.serviceName)||first.line;
}
function railOrderDetails(leg,day=state.data?.days.find(d=>d.n===leg.dayNumber)){
 const booking=plannedRailOrder(day,leg);
 if(!booking)return '';
 const {service,departure,arrival,seat,shownKrw,plannedYen,paidYen,roundTripPayment,includedInRoundTrip,source,status}=booking;
 const yen=paidYen??plannedYen;
 const details=[seat,departure.platform&&`출발 승강장 ${departure.platform}번`,arrival.platform&&`도착 승강장 ${arrival.platform}번`,
  includedInRoundTrip?'왕복 결제에 포함':Number.isFinite(shownKrw)&&`${status==='pending'?'기록 금액':roundTripPayment?'왕복 결제액':'결제액'} ${shownKrw.toLocaleString('ko-KR')}원`,
  Number.isFinite(yen)&&`${Number.isFinite(paidYen)?'특급권 결제액':'특급권'} ${yen.toLocaleString('ko-KR')}엔`].filter(Boolean).join(' · ');
 const pickup=status==='confirmed'?day.railTicketPickup:undefined;
 const label=pickup?`${pickup.provider} 예약 완료`:status==='confirmed'?'예약 확인':booking.bookingSeatKey&&Number.isFinite(plannedYen)?'구매 확인 필요':'계획편 · 발권 확인';
 return `<aside class="departure-route-choice" data-rail-order><b>${esc(label)} · ${esc(service)}</b><p>${esc(departure.station)} ${esc(departure.time)} → ${esc(arrival.station)} ${esc(arrival.time)}</p><small>${esc(details)}</small>${pickup?`<p>${esc(pickup.instructions)}</p>`:''}<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">공식 안내 ↗</a></aside>`;
}

function uniqueRailParts(legs){const seen=new Set();return legs.filter(Boolean).flatMap(railParts).filter(p=>{const info=railInfo(p);if(!info)return false;const key=namedTrainLogo(p)||info.code+'|'+info.color+'|'+(info.vehicle||'');if(seen.has(key))return false;seen.add(key);return true;});}
function railLegBadges(leg){return uniqueRailParts([leg]).map(p=>railLineBadge(p)).join('');}
function railDayKey(legs=state.routeData?.days?.[`${state.day}-${getVariant().id}`]||[]){
 return `<div class="day-line-key" aria-label="오늘 이용하는 교통 노선">${uniqueRailParts(legs).map(p=>`<span>${railLineBadge(p)}<span>${esc(p.line.replace(/ · .*/,''))}</span></span>`).join('')}</div>`;
}
function dailyRailFareLogos(row,legs){
 const leg=legs[row.legIndex-1];if(!leg)return '';
 const seen=new Set(),services=railParts({...leg,parts:leg.parts.filter(p=>['rail','metro'].includes(p.mode)&&(row.lineIds.length?row.lineIds.includes(p.lineId):row.lines.includes(p.line)))}).filter(p=>{const key=namedTrainLogo(p)||p.lineId||p.line;if(seen.has(key))return false;seen.add(key);return true;});
 return '<span class="daily-rail-logos">'+services.map(p=>(namedTrainLogo(p)?'':railCompanyLogo(p))+railLineBadge(p)).join('')+'</span>';
}
function dailyRailFareHtml(total){
 const legs=dailyRailLegs(state.day,getVariant().id),items=FareCore.railItems(legs);
 if(!items.length)return '<p class="daily-rail-empty">이 날짜에 예정된 일본 철도 구간이 없습니다.</p>';
 const amount=n=>n===null?'IC 요금 확인 필요':CurrencyDisplay.money(n,'JPY');
 const displayedPayments=new Set();
 const rows=items.map(row=>{
  const fare=legs[row.legIndex-1].fare,purchase=fare.purchase,ticket=purchase||fare.purchaseQuote;
  let charge=row.displayBlank?'':amount(row.icYen);
  let breakdown=row.reservedSurchargeYen==null?'':`${row.baseTicketYen!=null?'승차권':'IC 기본'} ${amount(row.baseTicketYen??row.baseIcYen)} + ${row.baseTicketYen!=null?'자유석 특급권':'특급·지정석권'} ${amount(row.reservedSurchargeYen)}`;
  let ticketNote=row.ticketRequired?(row.ticketLabel||'별도 티켓 필요')+(row.baseIcYen!=null||row.baseTicketYen!=null?' · IC 잔액만으로 승차 불가':''):'';
  if(fare.coveredByRoundTrip||purchase?.scope==='full'){
   const included=fare.coveredByRoundTrip||displayedPayments.has(row.legIndex);
   charge=included?'결제액에 포함':CurrencyDisplay.money(purchase.amount,purchase.currency);
   breakdown='';
   ticketNote=included?'':purchase.label||'승차권 결제액';
   displayedPayments.add(row.legIndex);
  }else if(ticket?.scope==='express'&&row.reservedSurchargeYen!=null&&!displayedPayments.has(row.legIndex)){
   const basic=row.baseIcYen??row.baseTicketYen;
   const ticketAmount=CurrencyDisplay.money(ticket.amount,ticket.currency);
   charge=ticket.currency==='KRW'?CurrencyDisplay.total({KRW:ticket.amount,JPY:basic}):amount(basic+ticket.amount);
   breakdown=`IC 기본 ${amount(basic)} + ${FareCore.farePartLabel(fare)} ${ticketAmount}`;
   displayedPayments.add(row.legIndex);
  }
  return `<li data-rail-fare-leg="${row.legIndex}"><div><strong class="daily-rail-line">${dailyRailFareLogos(row,legs)}<span class="daily-rail-name">${esc(row.lines.join(' → ')||'철도')}</span></strong><span>${esc(TripPersonal.station(row.from,row.fromJa))} → ${esc(TripPersonal.station(row.to,row.toJa))}</span>${row.combined?'<small>환승 포함 · 중복 합산 없음</small>':''}${breakdown?`<small>${esc(breakdown)}</small>`:''}${ticketNote?`<small>${esc(ticketNote)}</small>`:''}<small>확인 ${esc(row.checkedAt||'필요')}</small>${row.sources.length?`<details class="daily-rail-evidence"><summary>요금 기준</summary>${row.fareBasis?`<small>${esc(row.fareBasis)}</small>`:''}${row.sources.map((s,i)=>`<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">근거 ${i+1} ↗</a>`).join(' · ')}</details>`:''}</div><b>${esc(charge)}</b></li>`;
 });
 return `<section class="daily-rail-fares" aria-label="오늘 탑승 열차와 요금"><p>성인 1인 · 결제액과 추가 예상 운임 · 패스 할인 미적용</p><ol>${rows.join('')}</ol><div class="daily-rail-total"><span>철도 합계</span><strong>${esc(total)}</strong></div><p class="daily-rail-note">여행 전 운임 재확인</p></section>${state.day<=11?`<details class="daily-rail-pass"><summary>패스 비교 설정</summary>${passEditor()}</details>`:''}`;
}
function initRailHover(){
 railHoverCard=document.createElement('div');railHoverCard.id='railHoverCard';railHoverCard.className='rail-hover-card';railHoverCard.setAttribute('role','tooltip');railHoverCard.hidden=true;map.getContainer().appendChild(railHoverCard);
 map.on('movestart zoomstart click',hideRailHover);document.addEventListener('click',event=>{const b=event.target.closest('[data-route-direction]');if(!b)return;const group=railSymbolGroups.get(b.dataset.routeGroup),entry=group?.entries[Number(b.dataset.routeDirection)];if(!entry)return;selectMapMovement(entry.leg);map.closePopup();L.popup(symbolOptions(entry.leg)).setLatLng(group.point).setContent(directionHtml(group,entry)).openOn(map);});
}
let hoveredMapMovement=null;
function hideRailHover(){if(hoveredMapMovement){highlightMapMovement(hoveredMapMovement,false);hoveredMapMovement=null;}if(railHoverCard)railHoverCard.hidden=true;}
function railHoverHtml(leg,part){if(leg.travel)return `${travelLogo(part,'hover')}<div class="rail-hover-heading">${icon(part.mode)}<strong>${esc(part.line)}</strong></div><div class="rail-hover-stations">${esc(stationLabel(leg.from))} <span>→</span> ${esc(stationLabel(leg.to))}</div><div class="rail-hover-footer">${esc(leg.travel.depart)} → ${esc(leg.travel.arrive)}</div><div class="rail-hover-metrics"><div><small>소요시간</small><b>${esc(leg.durationLabel)}</b></div><div><small>${leg.fare.purchase?'결제액':leg.fare.status==='selectedQuote'?'이전 선택 견적':'현재 공개 운임'}</small><b>${esc(fareText(leg.fare,leg))}</b></div></div><div class="rail-hover-footer">${leg.fare.purchase?'사용자가 입력한 결제액':leg.fare.status==='selectedQuote'?'실제 결제액은 발권 때 확인':'이용일 요금은 발권 때 확인'}<br><span>${esc(part.mode==='flight'?(window.FlightPlayback?.geometryLabel(leg)||'개략 항로'):part.geometryAccuracy==='schematic'?'항만 연결 개략선':'해상 참고선')} · 클릭하면 상세</span></div>`;
 if(part.movement)return `<div class="rail-hover-heading"><strong>이동 전체</strong><span>${railLegBadges(leg)}</span></div><div class="rail-hover-stations">${esc(stationLabel(leg.from))} <span>→</span> ${esc(stationLabel(leg.to))}</div><div class="rail-hover-metrics"><div><small>전체 이동 거리</small><b>${distanceText(leg.distanceM)}</b></div><div><small>전체 구간 운임</small><b>${esc(fareText(leg.fare,leg))}</b></div></div><div class="rail-hover-through">${part.boardings>1?'환승 '+(part.boardings-1)+'회 · 상세에서 갈아타는 역 확인':part.boardings===1?'한 번 탑승 · 전체 경로 함께 선택':'도보 이동'}</div><div class="rail-hover-footer">${esc(leg.durationLabel)}<br><span>클릭하면 전체 노선·환승 상세</span></div>`;
 const walk=['walk','transfer'].includes(part.mode),fare=walk?'추가 0엔':fareText(leg.fare,leg);
 return `<div class="rail-hover-heading">${railBadge(part)}<strong>${esc(part.line)}</strong></div><div class="rail-hover-stations">${esc(stationLabel(part.from))} <span>→</span> ${esc(stationLabel(part.to))}</div><div class="rail-hover-metrics"><div><small>이동 거리</small><b>${distanceText(part.distanceM)}</b></div><div><small>${walk?'이 선의 요금':'전체 구간 운임'}</small><b>${esc(fare)}</b></div></div>${part.throughService?'<div class="rail-hover-through">직통 열차 · 환승 없이 계속 탑승</div>':''}<div class="rail-hover-footer">전체 이동 ${esc(leg.durationLabel)}<br><span>클릭하면 노선·환승 상세</span></div>`;
}
function positionRailHover(event){
 if(!railHoverCard||railHoverCard.hidden)return;
 const panel=map.getContainer(),p=event.containerPoint||map.latLngToContainerPoint(event.latlng),w=railHoverCard.offsetWidth,h=railHoverCard.offsetHeight;
 let x=p.x+18;if(x+w>panel.clientWidth-12)x=p.x-w-18;
 const y=p.y-h-16;
 railHoverCard.style.left=`${Math.max(12,Math.min(x,panel.clientWidth-w-12))}px`;
 railHoverCard.style.top=`${Math.max(12,Math.min(y,panel.clientHeight-h-12))}px`;
}
function showRailHover(event,leg,part){
 if(event.originalEvent?.pointerType==='touch')return;
 if(hoveredMapMovement&&hoveredMapMovement!==leg)highlightMapMovement(hoveredMapMovement,false);hoveredMapMovement=leg;highlightMapMovement(leg,true);
 railHoverCard.innerHTML=railHoverHtml(leg,part.movement?part:movementMapPlan(leg).hover);railHoverCard.hidden=false;positionRailHover(event);
}
function railMidpoint(coords,fraction=.5){
 const target=railPathLength(coords)*fraction;let travelled=0;
 for(let i=1;i<coords.length;i++){const a=coords[i-1],b=coords[i],d=L.latLng(a).distanceTo(L.latLng(b));if(travelled+d>=target){const t=d?(target-travelled)/d:0;return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}travelled+=d;}
 return coords[Math.floor(coords.length/2)];
}
function symbolOptions(leg){return DetailView.options('route-info-popup',{routeLegIndex:leg.legIndex,routeDay:leg.dayNumber,routeVariant:leg.variant});}
function visibleDirectionEntries(group){if(typeof routeAll==='boolean'&&!routeAll){const c=focusedContext(),i=focusedIndex(c),entries=group.entries.filter(e=>focusedMatch(e.leg,c,i));if(entries.length)return entries;}return group.entries;}
function directionHtml(group,entry){const entries=visibleDirectionEntries(group);return (entries.length>1?`<fieldset class="direction-options"><legend>겹친 경로 · 이동 방향 선택</legend>${entries.map(e=>`<button type="button" data-route-group="${esc(group.key)}" data-route-direction="${group.entries.indexOf(e)}" aria-pressed="${e===entry}">${e.leg.dayNumber}일차 · ${esc((e.part.mapSymbol||e.part).from)} → ${esc((e.part.mapSymbol||e.part).to)}</button>`).join('')}</fieldset>`:'')+(typeof overviewLegHtml==='function'?overviewLegHtml(entry.leg,null):legHtml(entry.leg,null));}
function addRailMapSymbol(part,leg){
 if(part.suppressSymbol)return;
 const sourcePart=part;part=part.mapSymbol||part;
 const info=railInfo(part)||(['flight','ferry','taxi'].includes(part.mode)?{code:part.mode==='flight'?'항공':part.mode==='ferry'?'선박':'Uber',color:MODE[part.mode].color}:null);if(!info||part.distanceM<350)return;
 const point=railMidpoint(part.coords),groupKey=(part.mapSymbolKey||part.lineId)+'|'+point.map(n=>n.toFixed(4)).join(','),entryKey=leg.legId+'|'+part.lineId+'|'+part.from+'|'+part.to;
 if(railSymbolKeys.has(entryKey))return;railSymbolKeys.add(entryKey);
 const existing=railSymbolGroups.get(groupKey);if(existing){existing.entries.push({part:sourcePart,leg});existing.marker.setTooltipContent?.(`${info.code} · ${existing.entries.length}개 이동 방향`);const el=existing.marker.getElement();if(el){el.setAttribute('aria-label',info.code+' '+part.line+' · 겹친 '+existing.entries.length+'개 이동 방향 선택');if(!el.querySelector('.route-direction-count'))el.insertAdjacentHTML('beforeend','<b class="route-direction-count">↔</b>');}return;}
 const group={key:groupKey,point,entries:[{part:sourcePart,leg}]};railSymbolGroups.set(groupKey,group);
 const compact=part.mode==='flight'?'항공':part.mode==='taxi'?'택시':part.mode==='ferry'?'배':info.code;
 const flightLogo=airlineLogo(part),brandedBus=!!busCompanyFor(part);
 const wideTrainLogo=romancecarLogo(part)||naritaExpressLogo(part);
 const className='rail-map-symbol '+(flightLogo?'airline-map-symbol':'compact-route-symbol'+(brandedBus?' bus-company-symbol':''));
 const html=flightLogo||(railInfo(part)?railLineBadge(part):'<span class="compact-mode-symbol">'+esc(compact)+'</span>');
 const iconSize=flightLogo?[100,40]:brandedBus?[104,66]:wideTrainLogo?[72,30]:[44,44];
 const iconAnchor=brandedBus?[52,42]:[iconSize[0]/2,iconSize[1]/2];
 const marker=L.marker(point,{icon:L.divIcon({className,html,iconSize,iconAnchor}),keyboard:true,zIndexOffset:-800,title:info.code+' '+part.line+' · 이동 방향·상세',alt:info.code+' '+part.from+' → '+part.to}).addTo(routeLayer);group.marker=marker;marker.getElement()?.setAttribute('aria-label',info.code+' '+part.line+' '+part.from+' → '+part.to+' 이동 상세');
 marker.on('click',()=>{hideRailHover();const entry=visibleDirectionEntries(group)[0];L.popup(symbolOptions(entry.leg)).setLatLng(point).setContent(directionHtml(group,entry)).openOn(map);});
 marker.on('mouseover',e=>{const entry=visibleDirectionEntries(group)[0];showRailHover(e,entry.leg,entry.part);});marker.on('mousemove',positionRailHover);marker.on('mouseout',hideRailHover);
}
