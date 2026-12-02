import { useEffect,useMemo,useRef,useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import type { Activity,Language,Theme } from '../types';
import { apiUrl,translator,useVisible } from '../lib';
import { Metrics } from './Common';
import { Icon,SportIcon } from './Icons';

type Detail={activity:Activity;coordinates:number[][];status:string};
type RouteFeature={type:'Feature';properties:{id:string};geometry:{type:'LineString';coordinates:number[][]}};
type RegionRoutes={features:RouteFeature[];noGps:number;requestKey:string};
export default function RouteMap({lang,theme,token,version,selected,onClear,region,regionName,date,distance,onClearRegion}:{lang:Language;theme:Theme;token:string;version?:number;selected:string;onClear:()=>void;region?:string;regionName?:string;date?:string;distance?:string;onClearRegion:()=>void}){
  const t=translator(lang),visibility=useVisible(),outer=useRef<HTMLElement|null>(null),container=useRef<HTMLDivElement|null>(null),map=useRef<MapboxMap|null>(null);
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[fullscreen,setFullscreen]=useState(false),[zoom,setZoom]=useState(10),[attempt,setAttempt]=useState(0);
  const [detail,setDetail]=useState<Detail|null>(null),[detailError,setDetailError]=useState(false);
  const [group,setGroup]=useState<RegionRoutes|null>(null),[groupError,setGroupError]=useState(false);
  const groupUrl=apiUrl('routes',{region,date,distance,v:version});
  const active=detail?.activity.id===selected?detail:null;
  const currentGroup=region&&group?.requestKey===groupUrl?group:null;
  const features=useMemo<RouteFeature[]>(()=>active&&active.coordinates.length>1?[{type:'Feature',properties:{id:active.activity.id},geometry:{type:'LineString',coordinates:active.coordinates}}]:!selected&&currentGroup?currentGroup.features:[],[active,selected,currentGroup]);
  const dataRef=useRef({features,selected,lang,theme});dataRef.current={features,selected,lang,theme};
  function paint(){
    const m=map.current;if(!m?.isStyleLoaded())return;
    const {features:routes,lang:l,theme:mode}=dataRef.current;
    for(const layer of m.getStyle().layers||[]){
      if(layer.type==='symbol'){
        if(/poi|transit|airport|building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
        else if(layer.layout?.['text-field'])m.setLayoutProperty(layer.id,'text-field',['coalesce',['get',l==='zh'?'name_zh-Hans':'name_en'],['get','name']]);
      }
      if(layer.type==='fill-extrusion'||/building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
    }
    const data:any={type:'FeatureCollection',features:routes};
    if(m.getSource('selected'))(m.getSource('selected') as any).setData(data);else m.addSource('selected',{type:'geojson',data});
    const color=mode==='light'?'#0c4a6e':'#ceff00';
    if(!m.getLayer('selected-line'))m.addLayer({id:'selected-line',type:'line',source:'selected',paint:{'line-color':color,'line-width':dataRef.current.selected?3.5:2},layout:{'line-cap':'round','line-join':'round'}});
    else{m.setPaintProperty('selected-line','line-color',color);m.setPaintProperty('selected-line','line-width',dataRef.current.selected?3.5:2);}
  }
  function fit(){
    const m=map.current,routes=dataRef.current.features;if(!m||!routes.length)return;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const route of routes)for(const [x,y]of route.geometry.coordinates){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    m.fitBounds([[minX,minY],[maxX,maxY]],{padding:{top:35,bottom:35,left:35,right:65},maxZoom:dataRef.current.selected?16:13,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500});
  }
  useEffect(()=>{
    setGroupError(false);
    if(!region||selected||!visibility.visible||group?.requestKey===groupUrl)return;
    const controller=new AbortController();
    fetch(groupUrl,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>{
      if(!controller.signal.aborted)setGroup({...value,requestKey:groupUrl});
    }).catch(e=>{if(e.name!=='AbortError')setGroupError(true);});
    return()=>controller.abort();
  },[groupUrl,region,selected,attempt,visibility.visible]);
  useEffect(()=>{
    setDetail(null);setDetailError(false);
    if(!selected||!visibility.visible)return;
    const controller=new AbortController();
    fetch(apiUrl(`activities/${selected}`),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>{
      if(controller.signal.aborted)return;setDetail(value);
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
      m.on('load',()=>{if(cancelled)return;clearTimeout(timer);setReady(true);setFailed(false);paint();});
      m.on('style.load',()=>paint());
      m.on('error',()=>setFailed(true));m.on('idle',()=>{if(m.isStyleLoaded())setFailed(false);});
      m.on('zoom',()=>setZoom(m.getZoom()));
    }).catch(()=>setFailed(true));
    return()=>{cancelled=true;clearTimeout(timer);map.current?.remove();map.current=null;setReady(false);};
  },[visibility.visible,token,attempt]);
  useEffect(()=>{map.current?.setStyle(`mapbox://styles/mapbox/${theme==='dark'?'dark':'light'}-v11`);},[theme]);
  useEffect(()=>{paint();},[features,selected,lang,ready]);
  useEffect(()=>{if(ready)fit();},[features,ready]);
  useEffect(()=>{
    if(!outer.current)return;const observer=new ResizeObserver(()=>map.current?.resize());observer.observe(outer.current);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!fullscreen)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setFullscreen(false);};const exit=()=>{if(!document.fullscreenElement)setFullscreen(false);requestAnimationFrame(()=>{map.current?.resize();fit();});};
    document.addEventListener('keydown',escape);document.addEventListener('fullscreenchange',exit);
    return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',escape);document.removeEventListener('fullscreenchange',exit);};
  },[fullscreen]);
  function toggleFullscreen(){
    if(fullscreen){if(document.fullscreenElement)void document.exitFullscreen();setFullscreen(false);}
    else{setFullscreen(true);void outer.current?.requestFullscreen?.().catch(()=>{});}
    setTimeout(()=>{map.current?.resize();fit();},60);
  }
  return <section className={`panel route-panel ${fullscreen?'map-fullscreen':''}`} ref={el=>{outer.current=el;visibility.ref(el);}} id="route-map" aria-label={t('map')}>
    <div className="panel-heading"><div><h2>{t('map')}</h2><p className="muted tiny">{selected?(active?`${features.length} ${t('route')}`:detailError?t('error'):t('loading')):region?(currentGroup?`${features.length} ${t('route')}`:groupError?t('error'):t('loading')):t('selectActivity')}</p></div><button className="quiet" title={lang==='zh'?'将当前显示的全部轨迹放入视野':'Fit all displayed routes'} disabled={!ready||!features.length} onClick={()=>fit()}><Icon name="location"/>{t('locate')}</button></div>
    {region&&<div className="map-region"><Icon name="location" size={16}/><span>{t('selectedRegion')}:</span><strong>{regionName||region}</strong><button className="text-button" onClick={onClearRegion}>{t('clear')} <Icon name="close" size={14}/></button></div>}
    {selected&&<div className="selected-route"><div><SportIcon sport={active?.activity.sport||'run'}/><strong>{active?.activity.name||(detailError?t('error'):t('loading'))}</strong></div><button className="text-button" onClick={onClear}>{t('clearSelected')}</button></div>}
    <div className="map-canvas"><div className="map-engine" ref={container}/>
      {!visibility.visible&&<div className="map-placeholder"><Icon name="map" size={42}/></div>}
      {(failed||!token)&&<div className="map-fallback"><FallbackRoutes features={features}/><span>{t('fallback')}</span><button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t('retry')}</button></div>}
      <div className="map-controls"><button title={t('zoomIn')} aria-label={t('zoomIn')} disabled={!ready||zoom>=20} onClick={()=>map.current?.zoomIn()}><Icon name="plus"/></button><button title={t('zoomOut')} aria-label={t('zoomOut')} disabled={!ready||zoom<=0} onClick={()=>map.current?.zoomOut()}><Icon name="minus"/></button><button className="fullscreen-control" title={fullscreen?t('exitFullScreen'):t('fullScreen')} aria-label={fullscreen?t('exitFullScreen'):t('fullScreen')} onClick={toggleFullscreen}><Icon name={fullscreen?'close':'fullscreen'}/></button></div>
    </div>
    {active&&<><Metrics activity={active.activity} lang={lang} compact/>{active.coordinates.length<2?<p className="map-note">{t('noGps')}</p>:active.status!=='complete'&&<p className="map-note">{t('pendingRoute')}</p>}</>}
    {!selected&&currentGroup&&currentGroup.noGps>0&&<p className="map-note">{currentGroup.noGps} {lang==='zh'?'次活动无可用轨迹':'activities without GPS'}</p>}
    {(detailError||groupError)&&<p className="map-note" role="status">{t('error')} <button onClick={()=>setAttempt(n=>n+1)}>{t('retry')}</button></p>}
  </section>;
}
function FallbackRoutes({features}:{features:RouteFeature[]}){
  if(!features.length)return <svg viewBox="0 0 600 280" aria-hidden="true"/>;
  const projection=([x,y]:number[])=>[x,-Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,y))*Math.PI/360))*180/Math.PI];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const routes=features.map(feature=>({id:feature.properties.id,points:feature.geometry.coordinates.map(projection)}));
  for(const route of routes)for(const [x,y]of route.points){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const width=maxX-minX||1e-6,height=maxY-minY||1e-6,scale=Math.min(540/width,220/height);
  return <svg viewBox="0 0 600 280" aria-label="GPS route preview">{routes.map(route=><polyline key={route.id} points={route.points.map(([x,y])=>`${30+(540-width*scale)/2+(x-minX)*scale},${30+(220-height*scale)/2+(y-minY)*scale}`).join(' ')} stroke="var(--accent)" strokeWidth="2" fill="none"/>)}</svg>;
}
