'use strict';
// Export Natural Earth 1:50m countries and places with Mapshaper before running this script.
// Countries use -simplify 45% keep-shapes and both exports use precision=0.0001.
const fs=require('node:fs'),path=require('node:path');
const [countriesPath,citiesPath]=process.argv.slice(2);
if(!countriesPath||!citiesPath)throw Error('Usage: node scripts/build-offline-world.cjs countries.json cities.json');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8')).features;
const sourceCountries=read(countriesPath),sourceCities=read(citiesPath);
const labelName=p=>(p.NAME_KO||p.NAME).trim();
const point=(name,lat,lng,minZoom)=>({name,lat:Number(lat.toFixed(4)),lng:Number(lng.toFixed(4)),minZoom});

const countries=sourceCountries.map(f=>f.properties)
 .filter(p=>Number.isFinite(p.LABEL_Y)&&Number.isFinite(p.LABEL_X))
 .sort((a,b)=>a.LABELRANK-b.LABELRANK)
 .map(p=>point(labelName(p),p.LABEL_Y,p.LABEL_X,p.LABELRANK<=2?0:p.LABELRANK<=4?2:4));
const cities=sourceCities.filter(f=>f.properties.ADM0CAP||f.properties.POP_MAX>=150000)
 .sort((a,b)=>b.properties.POP_MAX-a.properties.POP_MAX)
 .map(f=>{
  const p=f.properties,[lng,lat]=f.geometry.coordinates;
  const minZoom=p.POP_MAX>=5000000?4:p.ADM0CAP||p.POP_MAX>=1000000?5:6;
  return point(labelName(p),lat,lng,minZoom);
 });
cities.push(point('쓰시마',34.3,129.3,6));

const world={
 type:'FeatureCollection',
 source:'Natural Earth 1:50m Admin 0 Countries and Populated Places',
 licence:'Public domain',
 sourceUrls:[
  'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/',
  'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-populated-places/'
 ],
 features:sourceCountries.map(f=>({
  type:'Feature',properties:{name:labelName(f.properties),code:f.properties.ADM0_A3},geometry:f.geometry
 })),
 labels:{countries,cities}
};
const output=path.join(__dirname,'../japan-2027/assets/maps/offline-world.json');
fs.writeFileSync(output,JSON.stringify(world)+'\n');
console.log(`Offline world: ${world.features.length} areas, ${countries.length} country labels, ${cities.length} city labels`);
