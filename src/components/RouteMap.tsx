import { useEffect,useRef,useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import type { Activity,Language,Theme } from '../types';
import { apiUrl,translator,useVisible } from '../lib';
import { Metrics } from './Common';
import { Icon,SportIcon } from './Icons';

type Detail={activity:Activity;coordinates:number[][];status:string};
export default function RouteMap({lang,theme,token,version,selected,onClear}:{lang:Language;theme:Theme;token:string;version?:number;selected:string;onClear:()=>void}){
  const t=translator(lang),visibility=useVisible(),outer=useRef<HTMLElement|null>(null),container=useRef<HTMLDivElement|null>(null),map=useRef<MapboxMap|null>(null);
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[fullscreen,setFullscreen]=useState(false),[zoom,setZoom]=useState(10),[attempt,setAttempt]=useState(0);
  const [detail,setDetail]=useState<Detail|null>(null),[detailError,setDetailError]=useState(false);
  const active=detail?.activity.id===selected?detail:null;
  const dataRef=useRef({detail:active,selected,lang,theme});dataRef.current={detail:active,selected,lang,theme};
  function paint(){
    const m=map.current;if(!m?.isStyleLoaded())return;
    const {detail:d,selected:id,lang:l,theme:mode}=dataRef.current;
    for(const layer of m.getStyle().layers||[]){
      if(layer.type==='symbol'){
        if(/poi|transit|airport|building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
        else if(layer.layout?.['text-field'])m.setLayoutProperty(layer.id,'text-field',['coalesce',['get',l==='zh'?'name_zh-Hans':'name_en'],['get','name']]);
      }
      if(layer.type==='fill-extrusion'||/building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
    }
    const data:any={type:'FeatureCollection',features:d&&d.coordinates.length>1?[{type:'Feature',properties:{id},geometry:{type:'LineString',coordinates:d.coordinates}}]:[]};
    if(m.getSource('selected'))(m.getSource('selected') as any).setData(data);else m.addSource('selected',{type:'geojson',data});
    const color=mode==='light'?'#0c4a6e':'#ceff00';
    if(!m.getLayer('selected-line'))m.addLayer({id:'selected-line',type:'line',source:'selected',paint:{'line-color':color,'line-width':4.5},layout:{'line-cap':'round','line-join':'round'}});
    else m.setPaintProperty('selected-line','line-color',color);
  }
  function fit(points?:number[][]){
    const m=map.current,coords=points||dataRef.current.detail?.coordinates;if(!m||!coords||coords.length<2)return;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const [x,y]of coords){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    m.fitBounds([[minX,minY],[maxX,maxY]],{padding:60,maxZoom:16,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});
  }
  useEffect(()=>{
    setDetail(null);setDetailError(false);
    if(!selected||!visibility.visible)return;
    const controller=new AbortController();
    fetch(apiUrl(`activities/${selected}`),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>{
      if(controller.signal.aborted)return;setDetail(value);if(value.coordinates?.length>1)fit(value.coordinates);
    }).catch(e=>{if(e.name!=='AbortError')setDetailError(true);});
    return()=>controller.abort();
  },[selected,version,attempt,visibility.visible]);
  useEffect(()=>{
    if(!visibility.visible||!token||!container.current)return;
    let cancelled=false;const timer=setTimeout(()=>setFailed(true),10000);
    import('mapbox-gl').then(async module=>{
      await import('mapbox-gl/dist/mapbox-gl.css');if(cancelled)return;
      const mb=module.default;if(!mb.supported()){setFailed(true);return;}
      const m=new mb.Map({container:container.current!,accessToken:token,style:`mapbox://styles/mapbox/${dataRef.current.theme==='dark'?'dark':'light'}-v11`,center:[121.4,31.2],zoom:10,attributionControl:true});
      map.current=m;m.addControl(new mb.ScaleControl({unit:'metric'}),'bottom-left');
      m.on('load',()=>{if(cancelled)return;clearTimeout(timer);setReady(true);setFailed(false);paint();fit();});
      m.on('style.load',()=>paint());
      m.on('error',()=>setFailed(true));m.on('idle',()=>{if(m.isStyleLoaded())setFailed(false);});
      m.on('zoom',()=>setZoom(m.getZoom()));
    }).catch(()=>setFailed(true));
    return()=>{cancelled=true;clearTimeout(timer);map.current?.remove();map.current=null;setReady(false);};
  },[visibility.visible,token,attempt]);
  useEffect(()=>{map.current?.setStyle(`mapbox://styles/mapbox/${theme==='dark'?'dark':'light'}-v11`);},[theme]);
  useEffect(()=>{paint();},[active,selected,lang,ready]);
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
    else{setFullscreen(true);void outer.current?.requestFullscreen?.().catch(()=>{});}
    setTimeout(()=>map.current?.resize(),60);
  }
  return <section className={`panel route-panel ${fullscreen?'map-fullscreen':''}`} ref={el=>{outer.current=el;visibility.ref(el);}} id="route-map" aria-label={t('map')}>
    <div className="panel-heading"><div><h2>{t('map')}</h2><p className="muted tiny">{selected?(active?`${active.coordinates.length>1?1:0} ${t('route')}`:detailError?t('error'):t('loading')):t('selectActivity')}</p></div><button className="quiet" disabled={!ready||!active||active.coordinates.length<2} onClick={()=>fit()}><Icon name="location"/>{t('locate')}</button></div>
    {selected&&<div className="selected-route"><div><SportIcon sport={active?.activity.sport||'run'}/><strong>{active?.activity.name||(detailError?t('error'):t('loading'))}</strong></div><button className="text-button" onClick={onClear}>{t('clearSelected')}</button></div>}
    <div className="map-canvas"><div className="map-engine" ref={container}/>
      {!visibility.visible&&<div className="map-placeholder"><Icon name="map" size={42}/></div>}
      {(failed||!token)&&<div className="map-fallback"><FallbackRoute coordinates={active?.coordinates||[]}/><span>{t('fallback')}</span><button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t('retry')}</button></div>}
      <div className="map-controls"><button title={t('zoomIn')} aria-label={t('zoomIn')} disabled={!ready||zoom>=20} onClick={()=>map.current?.zoomIn()}><Icon name="plus"/></button><button title={t('zoomOut')} aria-label={t('zoomOut')} disabled={!ready||zoom<=0} onClick={()=>map.current?.zoomOut()}><Icon name="minus"/></button><button className="fullscreen-control" title={fullscreen?t('exitFullScreen'):t('fullScreen')} aria-label={fullscreen?t('exitFullScreen'):t('fullScreen')} onClick={toggleFullscreen}><Icon name={fullscreen?'close':'fullscreen'}/></button></div>
    </div>
    {active&&<><Metrics activity={active.activity} lang={lang} compact/>{active.coordinates.length<2?<p className="map-note">{t('noGps')}</p>:active.status!=='complete'&&<p className="map-note">{t('pendingRoute')}</p>}</>}
    {detailError&&<p className="map-note" role="status">{t('error')} <button onClick={()=>setAttempt(n=>n+1)}>{t('retry')}</button></p>}
    <div className="map-caption"><span>WGS84 · Mapbox</span><span>{selected?<button className="text-button" onClick={onClear}>{t('clearSelected')}</button>:t('selectActivity')}</span></div>
  </section>;
}
function FallbackRoute({coordinates}:{coordinates:number[][]}){
  if(coordinates.length<2)return <svg viewBox="0 0 600 280" aria-hidden="true"/>;
  const projection=([x,y]:number[])=>[x,-Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,y))*Math.PI/360))*180/Math.PI];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const points=coordinates.map(projection);
  for(const [x,y]of points){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const width=maxX-minX||1e-6,height=maxY-minY||1e-6,scale=Math.min(540/width,220/height);
  return <svg viewBox="0 0 600 280" aria-label="GPS route preview"><polyline points={points.map(([x,y])=>`${30+(540-width*scale)/2+(x-minX)*scale},${30+(220-height*scale)/2+(y-minY)*scale}`).join(' ')} stroke="var(--accent)" strokeWidth="3" fill="none"/></svg>;
}
