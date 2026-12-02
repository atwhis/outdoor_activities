import { Decoder,Stream } from '@garmin/fitsdk';
import { unzipSync,strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { wgs84 } from './geometry.mjs';

const finite=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const array=value=>value==null?[]:Array.isArray(value)?value:[value];
function utc(value){
  if(!value)return null;if(value instanceof Date)return value.getTime();
  const text=String(value).replace(' ','T');const time=Date.parse(/Z$|[+-]\d\d:\d\d$/.test(text)?text:text+'Z');
  return Number.isFinite(time)?time:null;
}
function fitRecords(bytes){
  const decoder=new Decoder(Stream.fromBuffer(Buffer.from(bytes)));
  if(!decoder.isFIT()||!decoder.checkIntegrity())throw new Error('Activity FIT file failed integrity validation');
  const {messages,errors}=decoder.read({mergeHeartRates:true});
  if(errors.length)throw new Error('Activity FIT file could not be fully decoded');
  return (messages.recordMesgs||[]).map(row=>({
    timestamp:utc(row.timestamp),
    lat:finite(row.positionLat)==null?null:row.positionLat*180/2147483648,
    lng:finite(row.positionLong)==null?null:row.positionLong*180/2147483648,
    hr:finite(row.heartRate),alt:finite(row.enhancedAltitude??row.altitude),distance:finite(row.distance),
  }));
}
function xmlRecords(bytes,format){
  const text=strFromU8(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('Activity XML declarations are not supported');
  const doc=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,processEntities:false}).parse(text);
  if(format==='gpx'){
    const tracks=array(doc.gpx?.trk).flatMap(t=>array(t.trkseg)).flatMap(s=>array(s.trkpt));
    const points=tracks.length?tracks:array(doc.gpx?.rte).flatMap(t=>array(t.rtept));
    return points.map(p=>({timestamp:utc(p.time),lat:finite(Number(p['@_lat'])),lng:finite(Number(p['@_lon'])),alt:finite(p.ele),hr:finite(p.extensions?.TrackPointExtension?.hr??p.extensions?.hr),distance:null}));
  }
  return array(doc.TrainingCenterDatabase?.Activities?.Activity).flatMap(a=>array(a.Lap)).flatMap(l=>array(l.Track)).flatMap(t=>array(t.Trackpoint)).map(p=>({
    timestamp:utc(p.Time),lat:finite(p.Position?.LatitudeDegrees),lng:finite(p.Position?.LongitudeDegrees),
    alt:finite(p.AltitudeMeters),hr:finite(p.HeartRateBpm?.Value),distance:finite(p.DistanceMeters),
  }));
}
export function parseActivityArchive(buffer,source){
  let total=0;
  const entries=unzipSync(new Uint8Array(buffer),{filter:file=>{
    if(!/\.(fit|gpx|tcx)$/i.test(file.name))return false;
    total+=file.originalSize;
    if(total>128*1024*1024)throw new Error('Activity archive exceeds 128 MiB expanded limit');
    return true;
  }});
  const files=Object.entries(entries).filter(([name])=>/\.(fit|gpx|tcx)$/i.test(name));
  if(!files.length){const error=new Error('Unsupported original activity format; summary retained');error.permanent=true;throw error;}
  let records=[];
  for(const [name,bytes]of files){
    const ext=name.toLowerCase().split('.').at(-1);
    records.push(...(ext==='fit'?fitRecords(bytes):xmlRecords(bytes,ext)));
  }
  records.sort((a,b)=>(a.timestamp??0)-(b.timestamp??0));
  const list=source.list||{},detail=source.detail||{},metadata=detail.metadataDTO||{},summary=detail.summaryDTO||{};
  let warning=null;
  if(metadata.trimmed){
    const start=utc(summary.startTimeGMT||list.startTimeGMT),end=utc(list.endTimeGMT)??(start==null?null:start+Number(summary.elapsedDuration||list.elapsedDuration)*1000);
    if(start==null||end==null||end<=start){records=[];warning='Trimmed activity has no usable time bounds; original route withheld';}
    else records=records.filter(r=>r.timestamp!=null&&r.timestamp>=start&&r.timestamp<=end);
  }
  const positioned=records.filter(r=>r.lat!=null&&r.lng!=null&&Math.abs(r.lat)<=90&&Math.abs(r.lng)<=180&&!(r.lat===0&&r.lng===0));
  let coordinates=positioned.map(r=>[r.lng,r.lat]);
  // Original FIT coordinates can remain WGS84 even when Connect JSON is GCJ-02.
  if(metadata.gcj02&&coordinates.length&&Number.isFinite(list.startLongitude)&&Number.isFinite(list.startLatitude)){
    const api=[list.startLongitude,list.startLatitude],original=coordinates[0],converted=wgs84(api);
    const distance=p=>Math.hypot(original[0]-p[0],original[1]-p[1]);
    if(distance(api)+.0001<distance(converted))coordinates=coordinates.map(wgs84);
  }
  const samples=positioned.length?positioned:records;
  const start=utc(list.startTimeGMT||summary.startTimeGMT)||samples.find(r=>r.timestamp!=null)?.timestamp||0;
  const body={
    latlng:{data:coordinates.map(([lng,lat])=>[lat,lng])},
    time:{data:samples.map(r=>r.timestamp==null?null:(r.timestamp-start)/1000)},
    altitude:{data:samples.map(r=>r.alt)},heartrate:{data:samples.map(r=>r.hr)},distance:{data:samples.map(r=>r.distance)},
    source:'garmin-original',warning,
  };
  return {coordinates,body,warning,records:records.length,status:coordinates.length>1?'complete':warning?'unavailable':'missing'};
}
