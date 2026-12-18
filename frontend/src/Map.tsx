import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Order, Rider, Store } from './api';

const icon=(emoji:string,color:string)=>L.divIcon({className:'map-pin-wrap',html:`<span class="map-pin" style="--pin:${color}">${emoji}</span>`,iconSize:[28,34],iconAnchor:[14,17]});
const riderIcon=icon('↗','#7c71ff'); const storeIcon=icon('⌂','#31c48d'); const orderIcon=icon('•','#f5b942');
function Recenter({riders}:{riders:Rider[]}){const map=useMap();useEffect(()=>{if(riders.length)map.setView([Number(riders[0].latitude),Number(riders[0].longitude)],12);},[riders,map]);return null;}
export function DashboardMap({riders,stores,orders,onSelectRider}:{riders:Rider[];stores:Store[];orders:Order[];onSelectRider:(r:Rider)=>void}){
 return <div className="map-frame"><MapContainer center={[18.5204,73.8567]} zoom={12} scrollWheelZoom className="leaflet-map"><TileLayer attribution='&copy; OpenStreetMap &copy; CARTO' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"/><Recenter riders={riders}/>{stores.map(s=><Marker key={s.id} position={[Number(s.latitude),Number(s.longitude)]} icon={storeIcon}><Popup>{s.name}</Popup></Marker>)}{orders.filter(o=>!['delivered','cancelled'].includes(o.status)).slice(0,45).map(o=><Marker key={o.id} position={[Number(o.customer_lat),Number(o.customer_lng)]} icon={orderIcon}><Popup>Order #{o.id.slice(0,7)} · {o.status}</Popup></Marker>)}{riders.map(r=><Marker key={r.id} position={[Number(r.latitude),Number(r.longitude)]} icon={riderIcon} eventHandlers={{click:()=>onSelectRider(r)}}><Popup>{r.name} · {r.active_orders}/2 active</Popup></Marker>)}</MapContainer><div className="map-legend"><span><i className="legend-rider"/> Riders</span><span><i className="legend-store"/> Stores</span><span><i className="legend-order"/> Customers</span></div></div>
}
