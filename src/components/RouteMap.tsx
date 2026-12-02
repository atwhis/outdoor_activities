import { useEffect,useRef,useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import type { Activity,Language,Theme } from '../types';
import { apiUrl,colors,translator,useApi,useVisible } from '../lib';
import { ApiState,Metrics } from './Common';
import { Icon,SportIcon } from './Icons';

type RouteData={features:any[];count:number;noGps:number;version:number;requestKey:string};
export default function RouteMap({lang,theme,token,params,selected,onSelect,onClear}:{lang:Language;theme:Theme;token:string;params:Record<string,unknown>;selected:string;onSelect:(id:string)=>void;onClear:()=>void}){
  const t=translator(lang),visibility=useVisible(),outer=useRef<HTMLElement|null>(null),container=useRef<HTMLDivElement|null>(null),map=useRef<MapboxMap|null>(null);
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[fullscreen,setFullscreen]=useState(false),[zoom,setZoom]=useState(2),[attempt,setAttempt]=useState(0);
  const [detail,setDetail]=useState<{activity:Activity;coordinates:number[][];status:string}|null>(null),[detailError,setDetailError]=useState(false);
  const [routes,setRoutes]=useState<RouteData|null>(null),[routesError,setRoutesError]=useState(false);
  const dataRef=useRef<{routes:RouteData|null;detail:typeof detail;selected:string;lang:Language}>({routes,detail,selected,lang});
  dataRef.current={routes,detail,selected,lang};const onSelectRef=useRef(onSelect);onSelectRef.current=onSelect;
  const url=apiUrl('routes',params);
  const fittedKey=useRef('');
  function paint(){
    const m=map.current;if(!m?.isStyleLoaded())return;
    const {routes:r,detail:d,selected:id,lang:l}=dataRef.current;
    for(const layer of m.getStyle().layers||[]){
      if(layer.type==='symbol'){
        if(/poi|transit|airport|building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
        else if(layer.layout?.['text-field'])m.setLayoutProperty(layer.id,'text-field',['coalesce',['get',l==='zh'?'name_zh-Hans':'name_en'],['get','name']]);
      }
      if(layer.type==='fill-extrusion' || /building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
    }
    const geo:any={type:'FeatureCollection',features:r?.features||[]};
    const selectedGeo:any={type:'FeatureCollection',features:d?.coordinates?.length&&d.coordinates.length>1?[{type:'Feature',properties:{id},geometry:{type:'LineString',coordinates:d.coordinates}}]:(r?.features||[]).filter(f=>f.properties.id===id)};
    for(const [source,value] of [['activities',geo],['selected',selectedGeo]] as const){
      if(m.getSource(source))(m.getSource(source) as any).setData(value);else m.addSource(source,{type:'geojson',data:value});
    }
    if(!m.getLayer('activity-lines'))m.addLayer({id:'activity-lines',type:'line',source:'activities',paint:{'line-color':['match',['get','sport'],'run',colors.run,'hike',colors.hike,'trail',colors.trail,colors.ride],'line-width':2,'line-opacity':id?.35:.85},layout:{'line-cap':'round','line-join':'round'}});
    else m.setPaintProperty('activity-lines','line-opacity',id?.35:.85);
    if(!m.getLayer('selected-line'))m.addLayer({id:'selected-line',type:'line',source:'selected',paint:{'line-color':document.documentElement.dataset.theme==='light'?'#0c4a6e':'#ceff00','line-width':4.5},layout:{'line-cap':'round','line-join':'round'}});
    else m.setPaintProperty('selected-line','line-color',document.documentElement.dataset.theme==='light'?'#0c4a6e':'#ceff00');
  }
  function fit(points?:number[][]){
    const m=map.current;if(!m)return;
    const coords=points||(dataRef.current.routes?.features||[]).flatMap(f=>f.geometry.coordinates);
    if(!coords.length)return;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const [x,y]of coords){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    m.fitBounds([[minX,minY],[maxX,maxY]],{padding:60,maxZoom:16,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});
  }
  useEffect(()=>{
    if(!visibility.visible)return;const controller=new AbortController();setRoutesError(false);
    fetch(url,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>setRoutes({...value,requestKey:url})).catch(e=>{if(e.name!=='AbortError')setRoutesError(true);});
    return()=>controller.abort();
  },[url,visibility.visible,attempt]);
  useEffect(()=>{
    if(!selected){setDetail(null);setDetailError(false);return;}
    const controller=new AbortController();setDetail(null);setDetailError(false);
    fetch(apiUrl(`activities/${selected}`),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>{setDetail(value);if(value.coordinates?.length>1)fit(value.coordinates);}).catch(e=>{if(e.name!=='AbortError')setDetailError(true);});
    return()=>controller.abort();
  },[selected,params.v]);
  useEffect(()=>{
    if(!visibility.visible||!token||!container.current)return;
    let cancelled=false;const timer=setTimeout(()=>setFailed(true),10000);
    import('mapbox-gl').then(async module=>{
      await import('mapbox-gl/dist/mapbox-gl.css');if(cancelled)return;
      const mb=module.default;if(!mb.supported()){setFailed(true);return;}
      const m=new mb.Map({container:container.current!,accessToken:token,style:`mapbox://styles/mapbox/${theme==='dark'?'dark':'light'}-v11`,center:[105,35],zoom:2.4,attributionControl:true});
      map.current=m;
      m.addControl(new mb.ScaleControl({unit:'metric'}),'bottom-left');
      m.on('load',()=>{if(cancelled)return;clearTimeout(timer);setReady(true);setFailed(false);paint();if(dataRef.current.detail?.coordinates?.length)fit(dataRef.current.detail.coordinates);else fit();});
      m.on('style.load',()=>paint());
      m.on('error',()=>setFailed(true));m.on('idle',()=>{if(m.isStyleLoaded())setFailed(false);});
      m.on('zoom',()=>setZoom(m.getZoom()));
      m.on('click',e=>{if(!m.getLayer('activity-lines'))return;const f=m.queryRenderedFeatures([[e.point.x-8,e.point.y-8],[e.point.x+8,e.point.y+8]],{layers:['activity-lines']})[0];const properties=(f as unknown as {properties?:{id?:string}})?.properties;if(properties?.id)onSelectRef.current(String(properties.id));});
    }).catch(()=>setFailed(true));
    return()=>{cancelled=true;clearTimeout(timer);map.current?.remove();map.current=null;setReady(false);};
    // Theme changes update the existing map below; initialization only depends on availability.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[visibility.visible,token,attempt]);
  useEffect(()=>{const m=map.current;if(m)m.setStyle(`mapbox://styles/mapbox/${theme==='dark'?'dark':'light'}-v11`);},[theme]);
  useEffect(()=>{paint();},[routes,detail,selected,lang,ready]);
  useEffect(()=>{if(!ready||!routes||(!routes.features.length&&!detail?.coordinates?.length))return;const parsed=new URL(routes.requestKey,location.origin);parsed.searchParams.delete('v');const key=parsed.toString();if(key!==fittedKey.current){fittedKey.current=key;if(detail?.coordinates?.length)fit(detail.coordinates);else fit();}},[routes,ready]);
  useEffect(()=>{
    if(!outer.current)return;const observer=new ResizeObserver(()=>map.current?.resize());observer.observe(outer.current);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!fullscreen)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setFullscreen(false);};const exit=()=>{if(!document.fullscreenElement)setFullscreen(false);};
    document.addEventListener('keydown',escape);document.addEventListener('fullscreenchange',exit);
    return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',escape);document.removeEventListener('fullscreenchange',exit);};
  },[fullscreen]);
  function toggleFullscreen(){
    if(fullscreen){if(document.fullscreenElement)void document.exitFullscreen();setFullscreen(false);}
    else {setFullscreen(true);void outer.current?.requestFullscreen?.().catch(()=>{});}
    setTimeout(()=>map.current?.resize(),60);
  }
  const fallback=failed||!token;
  return <section className={`panel route-panel ${fullscreen?'map-fullscreen':''}`} ref={el=>{outer.current=el;visibility.ref(el);}} id="route-map" aria-label={t('map')}>
    <div className="panel-heading"><div><h2>{t('map')}</h2><p className="muted tiny">{routes?.count??'—'} {t('route')}{routes?.noGps?` · ${routes.noGps} ${lang==='zh'?'次活动无轨迹':'without GPS'}`:''}</p></div><button className="quiet" onClick={()=>fit()}><Icon name="location"/>{t('locate')}</button></div>
    {selected&&<div className="selected-route"><div><SportIcon sport={detail?.activity.sport||'run'}/><strong>{detail?.activity.name||t('loading')}</strong></div><button className="text-button" onClick={onClear}>{t('clearSelected')}</button></div>}
    <div className="map-canvas"><div className="map-engine" ref={container}/>
      {!visibility.visible&&<div className="map-placeholder"><Icon name="map" size={42}/></div>}
      {fallback&&<div className="map-fallback"><FallbackRoutes features={routes?.features||[]} selected={selected}/><span>{t('fallback')}</span><button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t('retry')}</button></div>}
      {routesError&&<ApiState error retry={()=>setAttempt(n=>n+1)} lang={lang}/>}
      <div className="map-controls"><button title={t('zoomIn')} aria-label={t('zoomIn')} disabled={!ready||zoom>=20} onClick={()=>map.current?.zoomIn()}><Icon name="plus"/></button><button title={t('zoomOut')} aria-label={t('zoomOut')} disabled={!ready||zoom<=0} onClick={()=>map.current?.zoomOut()}><Icon name="minus"/></button><button className="fullscreen-control" title={fullscreen?t('exitFullScreen'):t('fullScreen')} aria-label={fullscreen?t('exitFullScreen'):t('fullScreen')} onClick={toggleFullscreen}><Icon name={fullscreen?'close':'fullscreen'}/></button></div>
    </div>
    {detail&&<><Metrics activity={detail.activity} lang={lang} compact/>{detail.coordinates.length<2?<p className="map-note">{t('noGps')}</p>:detail.status!=='complete'&&<p className="map-note">{t('pendingRoute')}</p>}</>}
    {detailError&&<p className="map-note" role="status">{t('error')} <button onClick={onClear}>{t('clearSelected')}</button></p>}
    <div className="map-caption"><span>WGS84 · Mapbox</span><span>{selected?<a href="#activity-records">{t('backRecords')}</a>:t('built')}</span></div>
  </section>;
}
function FallbackRoutes({features,selected}:{features:any[];selected:string}){
  const coords=features.flatMap(f=>f.geometry.coordinates);if(!coords.length)return <svg viewBox="0 0 600 280" aria-hidden="true"><path d="M0 140h600M300 0v280" stroke="currentColor" opacity=".12"/></svg>;
  const projection=([x,y]:number[])=>[x,-Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,y))*Math.PI/360))*180/Math.PI];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const xy of coords){const [x,y]=projection(xy);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const width=maxX-minX||1e-6,height=maxY-minY||1e-6,scale=Math.min(540/width,220/height);
  return <svg viewBox="0 0 600 280" aria-label="GPS route preview">{features.map(f=><polyline key={f.properties.id} points={f.geometry.coordinates.map((c:number[])=>{const [x,y]=projection(c);return `${30+(540-width*scale)/2+(x-minX)*scale},${30+(220-height*scale)/2+(y-minY)*scale}`;}).join(' ')} stroke={selected===f.properties.id?'var(--accent)':colors[f.properties.sport]} strokeWidth={selected===f.properties.id?3:1.2} fill="none"/>)}</svg>;
}
