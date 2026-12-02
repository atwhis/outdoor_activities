import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './config.mjs';

const load = name => { try { return JSON.parse(readFileSync(join(dataDir, name), 'utf8')); } catch { return null; } };
let china = load('geo-china.json'), world = load('geo-world.json');
export function reloadGeo() { china = load('geo-china.json'); world = load('geo-world.json'); }
export function geoData(scope) { return scope === 'world' ? world : china; }
// Invert the GCJ-02 offset only when Garmin explicitly marks API coordinates as GCJ-02.
export function wgs84([lng,lat]){
  if(lng<72.004||lng>137.8347||lat<.8293||lat>55.8271)return [lng,lat];
  const offset=(x,y)=>{
    let a=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x));
    let b=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x));
    a+=(20*Math.sin(6*x*Math.PI)+20*Math.sin(2*x*Math.PI))*2/3;
    a+=(20*Math.sin(y*Math.PI)+40*Math.sin(y/3*Math.PI))*2/3;
    a+=(160*Math.sin(y/12*Math.PI)+320*Math.sin(y*Math.PI/30))*2/3;
    b+=(20*Math.sin(6*x*Math.PI)+20*Math.sin(2*x*Math.PI))*2/3;
    b+=(20*Math.sin(x*Math.PI)+40*Math.sin(x/3*Math.PI))*2/3;
    b+=(150*Math.sin(x/12*Math.PI)+300*Math.sin(x/30*Math.PI))*2/3;
    return [b,a];
  };
  let x=lng,y=lat;
  for(let i=0;i<4;i++){
    const [dlng,dlat]=offset(x-105,y-35),rad=y/180*Math.PI;
    const magic=1-.006693421622965943*Math.sin(rad)**2,sqrt=Math.sqrt(magic);
    const dy=dlat*180/((6378245*(1-.006693421622965943)/(magic*sqrt))*Math.PI);
    const dx=dlng*180/(6378245/sqrt*Math.cos(rad)*Math.PI);
    x=lng-dx;y=lat-dy;
  }
  return [x,y];
}
export function decodePolyline(encoded) {
  if (!encoded || encoded.length > 2000000) return [];
  let index = 0, lat = 0, lng = 0; const out = [];
  function read() {
    let shift = 0, result = 0, b;
    do {
      if (index >= encoded.length || shift > 30) throw new Error('Invalid polyline');
      b = encoded.charCodeAt(index++) - 63;
      if (b < 0 || b > 63) throw new Error('Invalid polyline');
      result |= (b & 31) << shift; shift += 5;
    } while (b >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  }
  try {
    while (index < encoded.length) {
      lat += read(); lng += read();
      if (Math.abs(lat) > 9000000 || Math.abs(lng) > 18000000) return [];
      out.push([lng / 1e5, lat / 1e5]);
    }
  } catch { return []; }
  return out;
}
export function simplify(points, max = 120) {
  if (points.length <= max) return points;
  return Array.from({ length: max }, (_, i) => points[Math.round(i * (points.length - 1) / (max - 1))]);
}
const mercator = ([lng, lat]) => [lng, Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * Math.PI / 360)) * 180 / Math.PI];
export function thumbnail(points) {
  if (points.length < 2) return '';
  const p = simplify(points, 160).map(mercator);
  const xs = p.map(v => v[0]), ys = p.map(v => v[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  const scale = Math.min(144 / (w || 1e-6), 94 / (h || 1e-6));
  return p.map(([a,b]) => `${(8 + (144 - w * scale) / 2 + (a-x)*scale).toFixed(1)},${(8 + (94 - h * scale) / 2 + (y+h-b)*scale).toFixed(1)}`).join(' ');
}
function ringContains([x,y], ring) {
  let inside = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i], [c,d]=ring[j];
    if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}
function contains(point, geometry) {
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polygons.some(rings => ringContains(point, rings[0]) && !rings.slice(1).some(r => ringContains(point, r)));
}
export function locate(point) {
  if (!point) return { country: null, province: null };
  const province = china?.features?.find(f => contains(point, f.geometry));
  if (province) return { country: 'CHN', countryName: '中国', province: String(province.properties.adcode), provinceName: province.properties.name };
  const country = world?.features?.find(f => contains(point, f.geometry));
  return { country: country?.properties.ADM0_A3 || null, countryName: country?.properties.NAME || null, province: null };
}
