import type { StyleSpecification } from 'mapbox-gl';

export function tintLightStyle(style:StyleSpecification):StyleSpecification{
 return {...style,transition:{duration:0,delay:0},layers:style.layers.map(layer=>{
  if(layer.type==='background')return {...layer,paint:{...layer.paint,'background-color':'#F3F3EC'}};
  if(layer.type!=='fill')return layer;
  const color=/water/i.test(layer.id)?'#CBD9C8':/landuse|landcover|park/i.test(layer.id)?(/park|wood|forest|grass/i.test(layer.id)?'#DDE5D2':'#EAEBDD'):null;
  return color?{...layer,paint:{...layer.paint,'fill-color':color}}:layer;
 })};
}

const lightStyles=new Map<string,Promise<StyleSpecification>>();
export async function loadMapStyle(token:string,theme:'light'|'dark'){
 if(theme==='dark')return 'mapbox://styles/mapbox/dark-v11';
 let pending=lightStyles.get(token);
 if(!pending){
  pending=fetch(`https://api.mapbox.com/styles/v1/mapbox/light-v11?access_token=${encodeURIComponent(token)}`,{signal:AbortSignal.timeout(10000)})
   .then(async response=>{if(!response.ok)throw Error('Map style unavailable');return tintLightStyle(await response.json());})
   .catch(error=>{lightStyles.delete(token);throw error;});
  lightStyles.set(token,pending);
 }
 return structuredClone(await pending);
}
