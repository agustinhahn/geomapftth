import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import MapArea from './components/MapArea';
import { geocodeAddress } from './utils/geocoding';
import { getHaversineDistance } from './utils/distance';
import { exportToCSV, exportToJSON, exportToKML } from './utils/export';
import { calculateFiberTopology } from './utils/mst';
import { toPng } from 'html-to-image';

function App() {
  const [clients, setClients] = useState([]);
  const [naps, setNaps] = useState([]);
  const [config, setConfig] = useState({
    coverageRadius: 100,
    cityStr: "Rosario, Santa Fe, Argentina",
    showCircles: true,
    showLines: false
  });
  const [mapCenter, setMapCenter] = useState([-32.9468, -60.6393]);
  const [mapMode, setMapMode] = useState('idle'); // 'idle' | 'add_nap' | 'add_client' | 'add_olt'
  const [geocodingState, setGeocodingState] = useState({ status: 'idle', progress: 0, total: 0 });
  const [olt, setOlt] = useState(null);
  const [fiberEdges, setFiberEdges] = useState([]);
  const cancelGeocodeRef = useRef(false);
  const napIdCounter = useRef(1);
  const manualClientCounter = useRef(1);

  // Load JSON and deduplicate
  const handleLoadJSON = (rawList) => {
    const uniqueAddresses = [...new Set(rawList.filter(a => typeof a === 'string' && a.trim() !== ''))];
    
    const newClients = uniqueAddresses.map((addr, i) => ({
      id: `client-${Date.now()}-${i}`,
      address: addr.trim(),
      status: 'pending', 
    }));

    setClients(newClients);
    setNaps([]);
    napIdCounter.current = 1;
    setGeocodingState({ status: 'idle', progress: 0, total: newClients.length });
    cancelGeocodeRef.current = false;
    processGeocoding(newClients);
  };

  const processGeocoding = async (clientList) => {
    setGeocodingState(prev => ({ ...prev, status: 'running', total: clientList.length, progress: 0 }));
    let currentClients = [...clientList];
    
    for (let i = 0; i < currentClients.length; i++) {
       if (cancelGeocodeRef.current) {
          setGeocodingState(prev => ({ ...prev, status: 'done' }));
          break;
       }
       if (currentClients[i].status === 'ok' || currentClients[i].status === 'manual') {
          setGeocodingState(prev => ({ ...prev, progress: prev.progress + 1 }));
          continue;
       }

       currentClients[i].status = 'geocoding';
       setClients([...currentClients]);

       try {
         const result = await geocodeAddress(currentClients[i].address, config.cityStr);
         currentClients[i].status = 'ok';
         currentClients[i].lat = result.lat;
         currentClients[i].lng = result.lng;
       } catch (error) {
         currentClients[i].status = 'error';
         currentClients[i].error = error.message;
       }

       setClients([...currentClients]);
       setGeocodingState(prev => ({ ...prev, progress: i + 1 }));

       // Enforced delay
       await new Promise(r => setTimeout(r, 1100));
    }

    if (!cancelGeocodeRef.current) {
       setGeocodingState(prev => ({ ...prev, status: 'done' }));
       updateCoverageStats(naps, currentClients);
    }
  };

  const handleCancelGeocode = () => {
     cancelGeocodeRef.current = true;
  };

  const handleImportProject = (data) => {
    if (data.metadata?.config) setConfig(data.metadata.config);
    if (data.naps) setNaps(data.naps);
    if (data.clients) setClients(data.clients);
    
    if (data.olt !== undefined) setOlt(data.olt);
    else setOlt(null);

    if (data.olt) {
      setMapCenter([data.olt.lat, data.olt.lng]);
    } else if (data.naps && data.naps.length > 0) {
      setMapCenter([data.naps[0].lat, data.naps[0].lng]);
    }
    setFiberEdges([]);
    
    if (data.clients && data.naps) {
       updateCoverageStats(data.naps, data.clients);
    }
  };

  const updateCoverageStats = useCallback((currentNaps, currentClients) => {
    const updatedClients = [...currentClients];
    const updatedNaps = [...currentNaps];

    // Reset assigned NAPs
    updatedClients.forEach(c => {
       c.assignedNapId = null;
       c.distanceToNap = Infinity;
       c.isCovered = false;
    });

    updatedNaps.forEach(n => { n.clientsInRadius = 0; n.clientsTotal = 0; });

    // Re-evaluate coverage for every OK client
    updatedClients.forEach(client => {
       if (client.status !== 'ok' && client.status !== 'manual') return;
       
       if (updatedNaps.length > 0) {
          let minDist = Infinity;
          let bestNapId = null;
          updatedNaps.forEach(nap => {
             const d = getHaversineDistance(client.lat, client.lng, nap.lat, nap.lng);
             if (d < minDist) {
                minDist = d;
                bestNapId = nap.id;
             }
          });
          
          if (minDist <= config.coverageRadius) {
             client.assignedNapId = bestNapId;
             client.distanceToNap = minDist;
             client.isCovered = true;
          }
       }
    });

    // Update NAP counts based on assignments
    updatedNaps.forEach(nap => {
       const coveredClients = updatedClients.filter(c => c.assignedNapId === nap.id && c.isCovered);
       nap.clientsInRadius = coveredClients.length;
       // Total clients could just be the ones within coverage now since K-Means is gone
       nap.clientsTotal = coveredClients.length; 
    });

    setNaps(updatedNaps);
    setClients(updatedClients);
  }, [config.coverageRadius]);

  const handleMapClick = (lat, lng) => {
     if (mapMode === 'add_nap') {
        const newNap = {
           id: napIdCounter.current++,
           lat,
           lng,
           clientsInRadius: 0,
           clientsTotal: 0
        };
        const newNaps = [...naps, newNap];
        setMapMode('idle');
        updateCoverageStats(newNaps, clients);
     } else if (mapMode === 'add_client') {
        const newClient = {
           id: `manual-client-${Date.now()}-${manualClientCounter.current++}`,
           address: `Cliente Manual #${manualClientCounter.current - 1}`,
           status: 'manual',
           lat,
           lng,
           isCovered: false,
           distanceToNap: Infinity,
           assignedNapId: null
        };
        const newClients = [...clients, newClient];
        setMapMode('idle');
        updateCoverageStats(naps, newClients);
     } else if (mapMode === 'add_olt') {
        setOlt({ lat, lng });
        setMapMode('idle');
        setFiberEdges([]); // Reset fibers when OLT moves
     }
  };

  const handleClientDragEnd = (clientIds, newLat, newLng) => {
     const newClients = clients.map(c => {
        if (clientIds.includes(c.id)) {
           return { ...c, lat: newLat, lng: newLng, status: 'manual' };
        }
        return c;
     });
     updateCoverageStats(naps, newClients);
  };

  const handleNapDragEnd = (napId, newLat, newLng) => {
     const newNaps = naps.map(n => n.id === napId ? { ...n, lat: newLat, lng: newLng } : n);
     updateCoverageStats(newNaps, clients, config);
     setFiberEdges([]); // Reset fibers because NAP moved
  };

  const handleDeleteNap = (napId) => {
     const newNaps = naps.filter(n => n.id !== napId);
     updateCoverageStats(newNaps, clients, config);
     setFiberEdges([]);
  };

  const handleConnectNAPs = () => {
    if (olt && naps.length > 0) {
       const edges = calculateFiberTopology(olt, naps);
       setFiberEdges(edges);
    }
  };

  const handleExportImage = async () => {
    const node = document.querySelector('.leaflet-container');
    if (!node) return;
    try {
      const dataUrl = await toPng(node, { cacheBust: true, pixelRatio: 2 });
      const link = document.createElement('a');
      link.download = 'ftth_planning_map.png';
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Error exporting image:', err);
      alert('Error al generar la imagen. Intenta alejar el mapa un poco.');
    }
  };

  // Trigger recalculate if radius changes
  useEffect(() => {
     if (naps.length > 0 && clients.length > 0) {
        updateCoverageStats(naps, clients);
     }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.coverageRadius]);

  return (
    <div className="flex flex-col h-screen bg-dark-bg text-white font-sans overflow-hidden">
      <header className="h-14 px-6 flex items-center bg-dark-panel border-b border-gray-800 shrink-0 shadow-sm z-20 relative">
        <h1 className="text-lg font-bold flex items-center gap-2 tracking-wide">
          <span className="text-brand-blue">FTTH</span> Planner Pro
        </h1>
        <div className="ml-8 text-xs text-gray-400">Rosario, Santa Fe</div>
        <div className="ml-auto flex items-center gap-4 text-xs font-mono">
           {geocodingState.status === 'running' && (
              <span className="flex items-center gap-1 text-brand-blue animate-pulse"><div className="w-2 h-2 rounded-full bg-brand-blue" /> Procesando {geocodingState.progress}/{geocodingState.total}</span>
           )}
           {!navigator.onLine && <span className="text-brand-red font-bold">⚠️ Sin Conexión</span>}
        </div>
      </header>
      
      <main className="flex-1 flex w-full h-[calc(100vh-3.5rem)]">
        <Sidebar 
          clients={clients}
          naps={naps}
          olt={olt}
          config={config}
          setConfig={setConfig}
          onLoadJSON={handleLoadJSON}
          onImportProject={handleImportProject}
          mapMode={mapMode}
          setMapMode={setMapMode}
          onDeleteNap={handleDeleteNap}
          onConnectNAPs={handleConnectNAPs}
          onExportCSV={() => exportToCSV(naps, clients)}
          onExportJSON={() => exportToJSON(naps, clients, config)}
          onExportKML={() => exportToKML(naps, clients, olt, fiberEdges)}
          onExportImage={handleExportImage}
          geocodingState={geocodingState}
          onCancelGeocode={handleCancelGeocode}
        />

        <div className={`flex-1 relative bg-[#0a0a0a] ${mapMode !== 'idle' ? 'cursor-crosshair' : ''}`}>
           <MapArea 
             clients={clients}
             naps={naps}
             olt={olt}
             fiberEdges={fiberEdges}
             config={config}
             onNapDragEnd={handleNapDragEnd}
             onClientDragEnd={handleClientDragEnd}
             onMapClick={handleMapClick}
             mapMode={mapMode}
             setMapMode={setMapMode}
             onDeleteNap={handleDeleteNap}
             mapCenter={mapCenter}
             mapZoom={14}
           />
           {mapMode !== 'idle' && (
             <div className={`absolute top-4 left-1/2 -translate-x-1/2 z-[1000] text-white px-6 py-3 rounded-full shadow-lg font-bold pointer-events-none animate-bounce ${mapMode === 'add_nap' ? 'bg-brand-red' : mapMode === 'add_olt' ? 'bg-purple-600' : 'bg-green-500'}`}>
                Haz clic en el mapa para colocar {mapMode === 'add_nap' ? 'la caja NAP' : mapMode === 'add_olt' ? 'la Cabecera OLT' : 'el Cliente'}
             </div>
           )}
        </div>
      </main>
    </div>
  );
}

export default App;
