import React, { useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Circle, CircleMarker, Tooltip, Polyline, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default Leaflet marker icons in React
import iconRetina from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: iconRetina,
  iconUrl: iconUrl,
  shadowUrl: shadowUrl,
});

const createNapIcon = (id) => {
  return L.divIcon({
    className: 'custom-nap-icon',
    html: `<div style="background-color: #ef4444; color: white; border-radius: 50%; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 14px; border: 2px solid white; box-shadow: 0 3px 6px rgba(0,0,0,0.4);">${id}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
};

const createGroupIcon = (count, isCovered) => {
  const bgColor = isCovered ? '#22c55e' : '#3b82f6'; // Green if covered, Blue if not
  return L.divIcon({
    className: 'custom-group-icon',
    html: `<div style="background-color: ${bgColor}; color: white; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: bold; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">${count}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

const createSingleClientIcon = (status, isCovered) => {
  let bgColor = '#6b7280';
  if (isCovered) bgColor = '#22c55e';
  else if (status === 'ok') bgColor = '#3b82f6';
  else if (status === 'error') bgColor = '#f97316';
  else if (status === 'manual') bgColor = '#22c55e';

  const isManualStyle = status === 'manual' ? 'border: 2px dashed white;' : 'border: 2px solid white;';
  
  return L.divIcon({
    className: 'custom-client-icon',
    html: `<div style="background-color: ${bgColor}; border-radius: 50%; width: 14px; height: 14px; box-shadow: 0 2px 4px rgba(0,0,0,0.3); ${isManualStyle}"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
};

const createOltIcon = () => {
  return L.divIcon({
    className: 'custom-olt-icon',
    html: `<div style="background-color: #9333ea; color: white; border-radius: 4px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 10px; border: 2px solid white; box-shadow: 0 4px 8px rgba(0,0,0,0.5);">OLT</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
};

function MapUpdater({ center, zoom }) {
  const map = useMap();
  React.useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

function MapInteractionHandler({ onMapClick, mapMode }) {
  const map = useMapEvents({
    click(e) {
      if (mapMode === 'add_nap' || mapMode === 'add_client' || mapMode === 'add_olt') {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    }
  });
  
  // Adjust map cursor for feedback
  React.useEffect(() => {
    if (mapMode === 'add_nap' || mapMode === 'add_client' || mapMode === 'add_olt') {
      map.getContainer().style.cursor = 'crosshair';
    } else {
      map.getContainer().style.cursor = '';
    }
  }, [mapMode, map]);

  return null;
}

export default function MapArea({ 
  clients, 
  naps, 
  olt,
  fiberEdges,
  config, 
  onNapDragEnd,
  onClientDragEnd,
  mapCenter,
  mapZoom,
  onMapClick,
  mapMode,
  setMapMode,
  onDeleteNap
}) {
  const getClientColor = (status, isCovered) => {
    if (isCovered) return '#22c55e'; // Green if covered
    switch (status) {
      case 'ok': return '#3b82f6';
      case 'error': return '#f97316';
      case 'manual': return '#22c55e';
      default: return '#6b7280';
    }
  };

  // Group clients by exact coordinates so they don't overlap completely
  const groupedClients = useMemo(() => {
    const map = {};
    clients.forEach(c => {
       if (!c.lat || !c.lng) return;
       const key = `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`; // Group by close proximity (6 decimals)
       if (!map[key]) {
           map[key] = { lat: c.lat, lng: c.lng, clients: [], isCovered: false, assignedNapId: null };
       }
       map[key].clients.push(c);
       if (c.isCovered) {
          map[key].isCovered = true;
       }
       if (c.assignedNapId) {
          map[key].assignedNapId = c.assignedNapId;
       }
    });
    return Object.values(map);
  }, [clients]);

  return (
    <div className="w-full h-full relative z-0">
      <MapContainer 
        center={mapCenter} 
        zoom={mapZoom} 
        style={{ height: '100%', width: '100%', backgroundColor: '#1a1a2e' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> cartodb'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          crossOrigin="anonymous"
        />
        <MapUpdater center={mapCenter} zoom={mapZoom} />
        <MapInteractionHandler onMapClick={onMapClick} mapMode={mapMode} />

        {/* Grouped Clients */}
        {groupedClients.map((group, idx) => {
          let drawConnection = config.showLines && group.assignedNapId;
          let nap = drawConnection ? naps.find(n => n.id === group.assignedNapId) : null;
          
          const primaryClient = group.clients[0];
          const isMultiple = group.clients.length > 1;

          return (
            <React.Fragment key={`group-${idx}`}>
              {isMultiple ? (
                <Marker 
                  position={[group.lat, group.lng]} 
                  icon={createGroupIcon(group.clients.length, group.isCovered)}
                  draggable={true}
                  eventHandlers={{
                    dragstart: () => {
                      if (mapMode !== 'idle') setMapMode('idle');
                    },
                    dragend: (e) => {
                      const pos = e.target.getLatLng();
                      onClientDragEnd(group.clients.map(c => c.id), pos.lat, pos.lng);
                    }
                  }}
                >
                   <Tooltip>
                     <div className="text-sm max-h-48 overflow-y-auto w-64">
                       <strong className="block border-b border-gray-300 pb-1 mb-1">
                         {group.clients.length} Direcciones en este punto:
                       </strong>
                       <ul className="list-disc pl-4 text-xs font-mono">
                         {group.clients.map(c => (
                           <li key={c.id}>
                             {c.address} 
                             {c.distanceToNap !== undefined && c.distanceToNap !== Infinity && ` (${c.distanceToNap.toFixed(1)}m a NAP ${c.assignedNapId})`}
                           </li>
                         ))}
                       </ul>
                     </div>
                   </Tooltip>
                </Marker>
              ) : (
                <Marker
                  position={[group.lat, group.lng]}
                  icon={createSingleClientIcon(primaryClient.status, primaryClient.isCovered)}
                  draggable={true}
                  eventHandlers={{
                    dragstart: () => {
                      if (mapMode !== 'idle') setMapMode('idle');
                    },
                    dragend: (e) => {
                      const pos = e.target.getLatLng();
                      onClientDragEnd([primaryClient.id], pos.lat, pos.lng);
                    }
                  }}
                >
                  <Tooltip>
                    <div className="text-sm">
                      <strong>{primaryClient.address}</strong>
                      {primaryClient.error && <p className="text-red-500">{primaryClient.error}</p>}
                      {primaryClient.assignedNapId && <p>Asignado a NAP: {primaryClient.assignedNapId}</p>}
                      {primaryClient.distanceToNap !== undefined && primaryClient.distanceToNap !== Infinity && <p>Distancia: {primaryClient.distanceToNap.toFixed(1)}m</p>}
                      {primaryClient.isCovered ? <p className="text-green-500">En cobertura</p> : <p className="text-orange-500">Fuera de cobertura o sin NAP</p>}
                    </div>
                  </Tooltip>
                </Marker>
              )}

              {/* Draw average connection line to the group */}
              {drawConnection && nap && (
                 <Polyline 
                   positions={[[group.lat, group.lng], [nap.lat, nap.lng]]} 
                   pathOptions={{ color: '#4b5563', weight: 1.5, opacity: 0.5 }} 
                 />
              )}
            </React.Fragment>
          );
        })}

        {/* NAPs and Coverage Circles */}
        {naps.map((nap) => (
          <React.Fragment key={`nap-${nap.id}`}>
            <Marker
              position={[nap.lat, nap.lng]}
              icon={createNapIcon(nap.id)}
              draggable={true}
              eventHandlers={{
                dragstart: () => {
                  if (mapMode !== 'idle') setMapMode('idle');
                },
                dragend: (e) => {
                  const marker = e.target;
                  const position = marker.getLatLng();
                  onNapDragEnd(nap.id, position.lat, position.lng);
                },
              }}
            >
              <Tooltip>
                <div>
                  <strong>NAP {nap.id}</strong><br/>
                  Clientes cubiertos: {nap.clientsInRadius || 0}
                </div>
              </Tooltip>
              <Popup>
                <div className="text-center font-sans space-y-2 mt-1 min-w-[120px]">
                   <strong className="text-gray-800">NAP {nap.id}</strong>
                   <hr className="my-1"/>
                   <p className="text-gray-600 text-xs">Clientes: <span className="font-bold text-green-600">{nap.clientsInRadius || 0}</span></p>
                   <button 
                     onClick={(e) => { e.stopPropagation(); onDeleteNap(nap.id); }}
                     className="bg-red-500 hover:bg-red-600 text-white px-2 py-1.5 rounded text-xs w-full font-bold shadow-md transition-colors"
                   >
                     Eliminar NAP
                   </button>
                </div>
              </Popup>
            </Marker>
            
            {config.showCircles && (
              <Circle
                center={[nap.lat, nap.lng]}
                radius={config.coverageRadius}
                pathOptions={{
                  color: '#ef4444',
                  fillColor: '#ef4444',
                  fillOpacity: 0.15,
                  weight: 2,
                }}
              />
            )}
          </React.Fragment>
        ))}

        {/* OLT Marker */}
        {olt && (
          <Marker position={[olt.lat, olt.lng]} icon={createOltIcon()}>
            <Tooltip permanent direction="top" offset={[0, -16]} className="font-bold text-purple-600">
              Cabecera OLT
            </Tooltip>
          </Marker>
        )}

        {/* Fiber Topology Lines */}
        {fiberEdges && fiberEdges.map((edge, idx) => {
           const isBackbone = edge.type === '24F';
           const color = isBackbone ? '#f97316' : '#06b6d4'; // Orange for 24F, Cyan for 8F
           const weight = isBackbone ? 4 : 2;
           const dashArray = isBackbone ? null : '4 4';
           return (
             <Polyline 
               key={`fiber-${idx}`}
               positions={[[edge.from.lat, edge.from.lng], [edge.to.lat, edge.to.lng]]}
               pathOptions={{ color, weight, dashArray, opacity: 0.8 }}
             >
               <Tooltip sticky>
                 <div className="font-mono text-xs">
                   <strong style={{ color }}>Fibra {edge.type}</strong><br/>
                   Distancia: {Math.round(edge.distance)}m<br/>
                   NAPs Sub-rama: {edge.downstreamNaps}
                 </div>
               </Tooltip>
             </Polyline>
           );
        })}
      </MapContainer>
    </div>
  );
}
