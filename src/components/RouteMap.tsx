import { useEffect,useMemo,useRef,useState } from 'react';
import type { Map as MapboxMap } from 'mapbox-gl';
import type { Activity,Language,Theme } from '../types';
import { apiUrl,duration,km,pace,sportLabels,translator,useVisible } from '../lib';
import { loadMapStyle } from '../map-style';
import { Icon } from './Icons';
import { MapLoading } from './Common';

// Query from the browser so a remote visitor's IP is used, not the server's IP.
let visitorLocation:Promise<[number,number]|null>|undefined;
function locateVisitor(){
  return visitorLocation??=fetch('https://get.geojs.io/v1/ip/geo.json',{signal:AbortSignal.timeout(5000),credentials:'omit',referrerPolicy:'no-referrer'})
    .then(async response=>{if(!response.ok)throw Error('Location unavailable');const value=await response.json();
      if(!['string','number'].includes(typeof value.longitude)||!['string','number'].includes(typeof value.latitude)||String(value.longitude).trim()===''||String(value.latitude).trim()==='')return null;
      const lng=Number(value.longitude),lat=Number(value.latitude);
      return Number.isFinite(lng)&&Number.isFinite(lat)&&Math.abs(lng)<=180&&Math.abs(lat)<=85?[lng,lat] as [number,number]:null;
    }).catch(()=>null);
}
// Mapbox supplies the translated name; preserve label formatting and road references.
function localizedLabel(value:any):any{
  if(Array.isArray(value))return value[0]==='get'&&typeof value[1]==='string'&&/^name_/.test(value[1])?['get','name',...value.slice(2)]:value.map(localizedLabel);
  return typeof value==='string'?value.replace(/\{name_[^}]+\}/g,'{name}'):value;
}
type Detail={activity:Activity;coordinates:number[][];status:string};
type RouteFeature={type:'Feature';properties:{id:string};geometry:{type:'LineString';coordinates:number[][]}};
export default function RouteMap({lang,theme,token,version,selected,loadingConfig=false}:{lang:Language;theme:Theme;token:string;version?:number;selected:string;loadingConfig?:boolean}){
  const t=translator(lang),visibility=useVisible(),outer=useRef<HTMLElement|null>(null),container=useRef<HTMLDivElement|null>(null),map=useRef<MapboxMap|null>(null),mapTheme=useRef<Theme|null>(null);
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[fullscreen,setFullscreen]=useState(false),[attempt,setAttempt]=useState(0);
  const [visitorCenter,setVisitorCenter]=useState<[number,number]|null>(null);
  const [detail,setDetail]=useState<Detail|null>(null),[detailError,setDetailError]=useState(false),[detailAttempt,setDetailAttempt]=useState(0);
  const active=detail?.activity.id===selected?detail:null;
  const loadingMap=loadingConfig||Boolean(token&&!ready&&!failed);
  const features=useMemo<RouteFeature[]>(()=>active&&active.coordinates.length>1?[{type:'Feature',properties:{id:active.activity.id},geometry:{type:'LineString',coordinates:active.coordinates}}]:[],[active,selected]);
  const dataRef=useRef({features,selected,lang,theme});dataRef.current={features,selected,lang,theme};
  function paint(){
    const m=map.current;if(!m)return;
    // A style can be installed while its tiles are still loading; retry instead of losing the route update.
    if(!m.isStyleLoaded()){m.once('idle',paint);return;}
    const {features:routes,theme:mode}=dataRef.current;
    for(const layer of m.getStyle().layers||[]){
      if(layer.type==='symbol'){
        if(/poi|transit|airport|building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
        else if(layer.layout?.['text-field'])m.setLayoutProperty(layer.id,'text-field',localizedLabel(layer.layout['text-field']));
      }
      if(layer.type==='fill-extrusion'||/building/i.test(layer.id))m.setLayoutProperty(layer.id,'visibility','none');
    }
    const data:any={type:'FeatureCollection',features:routes};
    if(m.getSource('selected'))(m.getSource('selected') as any).setData(data);else m.addSource('selected',{type:'geojson',data});
    const color=mode==='light'?'#2E5148':'#F0AB87';
    if(!m.getLayer('selected-line'))m.addLayer({id:'selected-line',type:'line',source:'selected',paint:{'line-color':color,'line-width':dataRef.current.selected?3.5:2},layout:{'line-cap':'round','line-join':'round'}});
    else{m.setPaintProperty('selected-line','line-color',color);m.setPaintProperty('selected-line','line-width',dataRef.current.selected?3.5:2);}
  }
  function fit(){
    const m=map.current,routes=dataRef.current.features;if(!m||!routes.length)return;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const route of routes)for(const [x,y]of route.geometry.coordinates){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    const options={padding:{top:35,bottom:85,left:30,right:75},maxZoom:dataRef.current.selected?16:13,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500};
    const camera=m.cameraForBounds([[minX,minY],[maxX,maxY]],options);if(!camera)return;
    if(dataRef.current.selected&&camera.zoom!==undefined)camera.zoom=Math.max(m.getMinZoom(),camera.zoom-1);
    m.flyTo({...camera,...options});
  }
  useEffect(()=>{
    if(!visibility.visible||!token)return;
    let cancelled=false;void locateVisitor().then(center=>{if(!cancelled)setVisitorCenter(center);});
    return()=>{cancelled=true;};
  },[visibility.visible,token]);
  useEffect(()=>{
    if(ready&&!selected)map.current?.jumpTo({center:visitorCenter||[0,20],zoom:visitorCenter?10:1.5});
  },[ready,selected,visitorCenter]);
  useEffect(()=>{
    setDetail(null);setDetailError(false);
    if(!selected||!visibility.visible)return;
    const controller=new AbortController(),timer=setTimeout(()=>{setDetailError(true);controller.abort();},15000);
    fetch(apiUrl(`activities/${selected}`),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(value=>{
      if(controller.signal.aborted)return;setDetail(value);
    }).catch(e=>{if(e.name!=='AbortError')setDetailError(true);}).finally(()=>clearTimeout(timer));
    return()=>{clearTimeout(timer);controller.abort();};
  },[selected,version,detailAttempt,visibility.visible]);
  useEffect(()=>{
    if(!visibility.visible||!token||!container.current)return;
    let cancelled=false;const timer=setTimeout(()=>setFailed(true),10000);
    import('mapbox-gl').then(async module=>{
      await import('mapbox-gl/dist/mapbox-gl.css');if(cancelled)return;
      const mb=module.default;if(!mb.supported()){setFailed(true);return;}
      const initialTheme=dataRef.current.theme,style=await loadMapStyle(token,initialTheme);if(cancelled)return;
      mapTheme.current=initialTheme;
      const m=new mb.Map({container:container.current!,accessToken:token,style,center:[0,20],zoom:1.5,attributionControl:false,language:dataRef.current.lang==='zh'?'zh-Hans':'en'});
      map.current=m;m.addControl(new mb.NavigationControl({showCompass:false}),'top-right');m.addControl(new mb.AttributionControl({compact:false}),'bottom-right');
      m.on('load',()=>{if(cancelled)return;clearTimeout(timer);setReady(true);setFailed(false);paint();});
      m.on('style.load',()=>paint());
      m.on('error',()=>setFailed(true));m.on('idle',()=>{if(m.isStyleLoaded())setFailed(false);});

    }).catch(()=>{if(!cancelled)setFailed(true);});
    return()=>{cancelled=true;clearTimeout(timer);map.current?.remove();map.current=null;setReady(false);};
  },[visibility.visible,token,attempt]);
  useEffect(()=>{
    const m=map.current;if(!m||mapTheme.current===theme)return;
    let cancelled=false;loadMapStyle(token,theme).then(style=>{if(cancelled||map.current!==m)return;mapTheme.current=theme;m.setStyle(style);}).catch(()=>{if(!cancelled)setFailed(true);});
    return()=>{cancelled=true;};
  },[theme,ready,token]);
  useEffect(()=>{
    const m=map.current;if(!ready||!m)return;
    m.setLanguage(lang==='zh'?'zh-Hans':'en');
    const labels:[string,string][]=[['.mapboxgl-ctrl-zoom-in',t('zoomIn')],['.mapboxgl-ctrl-zoom-out',t('zoomOut')],['.mapboxgl-ctrl-attrib-button',lang==='zh'?'地图来源信息':'Map attribution'],['.mapboxgl-canvas',t('map')]];
    for(const [selector,label]of labels){const element=m.getContainer().querySelector(selector);element?.setAttribute('aria-label',label);element?.setAttribute('title',label);element?.querySelector('.mapboxgl-ctrl-icon')?.setAttribute('title',label);}
  },[lang,ready]);
  useEffect(()=>{paint();},[features,selected,ready]);
  useEffect(()=>{if(ready)fit();},[features,ready]);
  useEffect(()=>{
    if(!container.current)return;const observer=new ResizeObserver(()=>{map.current?.resize();fit();});observer.observe(container.current);return()=>observer.disconnect();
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
    <div className="map-canvas"><div className="map-engine" ref={container}/>
      {loadingMap&&<div className="map-initial-loading"><MapLoading lang={lang}/></div>}
      {!loadingConfig&&(failed||!token)&&<div className="map-fallback"><FallbackRoutes features={features}/><div className="map-basemap-status" role="status"><Icon name="map" size={16}/><span>{t(!token?'basemapMissing':features.length?'fallback':'basemapWaiting')}</span>{token&&<button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t('retry')}</button>}</div></div>}
      <div className="map-toolbar"><button className="icon-button" title={t('locate')} aria-label={t('locate')} disabled={!ready||!features.length||failed} onClick={fit}><Icon name="location"/></button></div>
      {active&&<div className="map-information" tabIndex={0} role="group" aria-label={lang==='zh'?'活动信息，可横向滚动查看':'Activity details, scroll horizontally to view'}><div className="map-activity-title">{active.activity.localStart.replace('T',' ').slice(0,16).replaceAll('-','.')} · {sportLabels[lang][active.activity.sport]}</div><div className="map-activity-values"><span><Icon name="distance"/>{km(active.activity.distance)} <small>km</small></span><span title={lang==='zh'?'移动配速':'Moving pace'}><Icon name="pace"/>{pace(active.activity.moving&&active.activity.distance?active.activity.moving/active.activity.distance*1000:null)}<small>/km</small></span><span><Icon name="clock"/>{duration(active.activity.elapsed)}</span></div></div>}
      {selected&&!active&&(!loadingMap||detailError)&&<div className="map-state" role="status">{!detailError&&<i className="map-loading-dot" aria-hidden="true"/>}{t(detailError?'routeError':'loadingRoute')}{detailError&&<button onClick={()=>setDetailAttempt(n=>n+1)}>{t('retry')}</button>}</div>}
      {active&&active.coordinates.length<2&&<div className="map-state" role="status">{t('noGps')}</div>}
      {active&&active.coordinates.length>1&&active.status!=='complete'&&<div className="map-pending">{t('pendingRoute')}</div>}
      <div className="map-controls mapboxgl-ctrl mapboxgl-ctrl-group"><button className={fullscreen?'mapboxgl-ctrl-shrink':'mapboxgl-ctrl-fullscreen'} title={fullscreen?t('exitFullScreen'):t('fullScreen')} aria-label={fullscreen?t('exitFullScreen'):t('fullScreen')} onClick={toggleFullscreen}><span className="mapboxgl-ctrl-icon" aria-hidden="true"/></button></div>
    </div>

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
