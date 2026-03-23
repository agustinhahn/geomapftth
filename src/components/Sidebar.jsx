import React, { useState, useRef } from 'react';
import { Play, MapPin, AlertTriangle, Download, Settings, Users, Crosshair, Plus, Trash2, StopCircle, Server, GitFork, Image, Map, Upload } from 'lucide-react';
import { parseKMLToProject } from '../utils/import';

export default function Sidebar({ 
  clients, 
  naps, 
  olt,
  config, 
  setConfig, 
  onLoadJSON,
  onImportProject,
  mapMode,
  setMapMode,
  onDeleteNap,
  onConnectNAPs,
  onExportCSV,
  onExportJSON,
  onExportKML,
  onExportImage,
  geocodingState,
  onCancelGeocode
}) {
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');
  const fileInputRef = useRef(null);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target.result;
        if (file.name.endsWith('.kml')) {
          const parsedData = parseKMLToProject(text);
          onImportProject(parsedData);
        } else if (file.name.endsWith('.json')) {
          const parsedData = JSON.parse(text);
          // Distinguish between raw address list and a previously saved project
          if (parsedData.naps !== undefined && parsedData.clients !== undefined) {
            onImportProject(parsedData);
          } else {
             // Treat as raw list
             const list = parsedData.clientes || parsedData.direcciones;
             if (Array.isArray(list)) {
                onLoadJSON(list);
             }
          }
        }
      } catch (err) {
         alert("Error leyendo el archivo: " + err.message);
      }
      e.target.value = ''; // Reset input
    };
    reader.readAsText(file);
  };

  const handleLoad = () => {
    try {
      const parsed = JSON.parse(jsonText);
      const list = parsed.clientes || parsed.direcciones;
      if (!Array.isArray(list)) {
         setJsonError("JSON debe contener un array en 'clientes' o 'direcciones'.");
         return;
      }
      setJsonError('');
      onLoadJSON(list);
    } catch (e) {
      setJsonError("JSON mal formado. Verifica la sintaxis.");
    }
  };

  const geocodedCount = clients.filter(c => c.status === 'ok' || c.status === 'manual').length;
  const errorCount = clients.filter(c => c.status === 'error').length;
  const inRadiusCount = clients.filter(c => c.isCovered).length;
  const outRadiusCount = geocodedCount - inRadiusCount;
  const timeRemaining = geocodingState.status === 'running' 
      ? Math.ceil((geocodingState.total - geocodingState.progress) * 1.1) 
      : 0;

  return (
    <aside className="w-[400px] bg-dark-panel flex flex-col border-r border-gray-800 z-10 shrink-0 h-full overflow-hidden text-sm">
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        
        {/* Input Section */}
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-gray-200 flex items-center gap-2">
            <Users size={18} className="text-brand-blue" />
            Cargar Clientes
          </h2>
          <textarea 
            className="w-full h-24 bg-gray-900 border border-gray-700 rounded-md p-2 text-gray-300 font-mono text-xs focus:border-brand-blue focus:outline-none placeholder-gray-600"
            placeholder={`{\n  "clientes": [\n    "BERMUDEZ 6694",\n    "SAN MARTIN 1234"\n  ]\n}`}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            disabled={geocodingState.status === 'running'}
          />
          {jsonError && <p className="text-brand-red text-xs mt-1 bg-red-950/30 p-2 rounded">{jsonError}</p>}
          <button 
             onClick={handleLoad}
             disabled={geocodingState.status === 'running' || !jsonText.trim()}
             className="w-full flex items-center justify-center gap-2 bg-brand-blue hover:bg-blue-600 disabled:opacity-50 text-white py-2 rounded-md transition-colors font-semibold shadow-md"
          >
             <Play size={16} /> Procesar Direcciones
          </button>
          
          <div className="pt-2 mt-2 border-t border-gray-800">
             <input type="file" ref={fileInputRef} accept=".json,.kml" onChange={handleFileUpload} className="hidden" />
             <button 
               onClick={() => fileInputRef.current.click()}
               className="w-full flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-md transition-colors font-semibold shadow-md text-xs"
             >
               <Upload size={14} /> Restaurar Mapa (KML / JSON)
             </button>
          </div>
        </section>

        {/* Progress Section */}
        {geocodingState.status !== 'idle' && (
          <section className="bg-gray-900/50 border border-gray-800 rounded-md p-3 space-y-2 relative overflow-hidden">
             {geocodingState.status === 'running' && (
                <div className="absolute top-0 right-0 p-1">
                   <button onClick={onCancelGeocode} className="text-xs text-red-400 hover:text-red-300 px-2 py-1 bg-red-900/20 rounded flex items-center gap-1"><StopCircle size={12}/> Cancelar</button>
                </div>
             )}
             <div className="flex justify-between items-center text-xs">
                <span className="text-gray-300">
                  {geocodingState.status === 'running' ? 'Geocodificando...' : 'Geocodificación Completada'}
                </span>
                <span className="font-mono text-brand-blue font-bold">
                  {geocodingState.progress} / {geocodingState.total}
                </span>
             </div>
             <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-brand-blue h-full transition-all duration-300"
                  style={{ width: `${geocodingState.total ? (geocodingState.progress / geocodingState.total) * 100 : 0}%` }}
                />
             </div>
             {geocodingState.status === 'running' && (
                <div className="text-right text-xs text-gray-500 font-mono">
                   ~ {timeRemaining}s restantes
                </div>
             )}
          </section>
        )}

        {/* Dashboard Stats */}
        {clients.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-gray-200 flex items-center gap-2">
              <Crosshair size={18} className="text-green-500" />
              Resumen General
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-gray-900 border border-gray-800 p-2 rounded-md transition-colors hover:border-gray-600">
                 <div className="text-gray-400 text-[10px] uppercase tracking-wider">Total Cargados</div>
                 <div className="text-lg font-mono text-white">{clients.length}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 p-2 rounded-md transition-colors hover:border-gray-600">
                 <div className="text-gray-400 text-[10px] uppercase tracking-wider">Geocodif. OK</div>
                 <div className="text-lg font-mono text-brand-blue">{geocodedCount} <span className="text-xs text-gray-500">({clients.length ? Math.round((geocodedCount/clients.length)*100) : 0}%)</span></div>
              </div>
              <div className="bg-emerald-950/20 border border-emerald-900/50 p-2 rounded-md transition-colors hover:border-emerald-800/50">
                 <div className="text-emerald-400/70 text-[10px] uppercase tracking-wider">Cubiertos por NAPs</div>
                 <div className="text-lg font-mono text-green-500">{inRadiusCount}</div>
              </div>
              <div className="bg-orange-950/20 border border-orange-900/50 p-2 rounded-md transition-colors hover:border-orange-800/50">
                 <div className="text-orange-400/70 text-[10px] uppercase tracking-wider">Fuera de cobertura</div>
                 <div className="text-lg font-mono text-orange-500">{outRadiusCount} <span className="text-brand-red text-xs">{errorCount > 0 ? `+ ${errorCount} error` : ''}</span></div>
              </div>
            </div>

            {/* Place NAP Actions */}
            <div className="mt-4 p-3 bg-brand-blue/10 border border-brand-blue/30 rounded-lg flex flex-col gap-2">
               <div className="text-sm font-semibold text-blue-200">Herramientas Manuales</div>
               <p className="text-xs text-blue-200/70 mb-1">Añade cajas o clientes con un clic, o arrastra los puntos existentes en el mapa para corregirlos.</p>
               <div className="flex gap-2">
                 <button 
                    onClick={() => setMapMode('add_nap')}
                    className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-md font-bold transition-all shadow-md text-xs border border-brand-red ${mapMode === 'add_nap' ? 'bg-brand-red text-white animate-pulse' : 'bg-brand-red/10 text-brand-red hover:bg-brand-red hover:text-white'}`}
                 >
                    <MapPin size={14} /> Caja (NAP)
                 </button>
                 <button 
                    onClick={() => setMapMode('add_client')}
                    className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-md font-bold transition-all shadow-md text-xs border border-green-500 ${mapMode === 'add_client' ? 'bg-green-500 text-white animate-pulse' : 'bg-green-500/10 text-green-500 hover:bg-green-500 hover:text-white'}`}
                 >
                    <Users size={14} /> Cliente
                 </button>
               </div>
               
               <div className="pt-2 border-t border-brand-blue/20 mt-1">
                 <button 
                    onClick={() => setMapMode('add_olt')}
                    className={`w-full flex items-center justify-center gap-2 py-2 rounded-md font-bold transition-all shadow-md text-xs border border-purple-500 ${mapMode === 'add_olt' ? 'bg-purple-600 text-white animate-pulse' : 'bg-purple-500/10 text-purple-400 hover:bg-purple-600 hover:text-white'}`}
                 >
                    <Server size={14} /> Definir Cabecera (OLT)
                 </button>
               </div>
               
               <hr className="border-gray-700 my-1"/>
               
               <button 
                  onClick={onConnectNAPs}
                  disabled={!olt || naps.length === 0}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-md font-bold transition-all shadow-md text-xs bg-brand-blue hover:bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
               >
                  <GitFork size={14} /> CONECTAR CAJAS (Simulación Red)
               </button>
            </div>
            
            {/* NAP Summary List */}
            {naps.length > 0 && (
              <div className="mt-2 text-xs border border-gray-700 rounded-md overflow-hidden bg-gray-900 shadow-md">
                 <div className="bg-gray-800 p-2 font-semibold text-gray-200 flex justify-between items-center">
                    <span>Lista de Cajas ({naps.length})</span>
                    <span className="bg-gray-700 px-2 py-1 rounded text-[10px]">Radio: {config.coverageRadius}m</span>
                 </div>
                 <div className="max-h-48 overflow-y-auto">
                    {naps.map(nap => (
                      <div key={nap.id} className="flex justify-between items-center p-2 border-b border-gray-800/50 hover:bg-gray-800/80 transition-colors last:border-b-0">
                        <div className="flex items-center gap-2">
                           <span className="font-mono bg-red-500/20 text-red-500 px-1.5 py-0.5 rounded font-bold">#{nap.id}</span>
                           <span className="text-gray-300">Cubiertos: <span className="text-green-400 font-bold">{nap.clientsInRadius || 0}</span></span>
                        </div>
                        <button 
                           onClick={() => onDeleteNap(nap.id)}
                           className="text-gray-500 hover:text-red-400 p-1 rounded hover:bg-gray-800 transition-colors"
                           title="Eliminar NAP"
                        >
                           <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                 </div>
              </div>
            )}
            
            {/* Alerts */}
            {errorCount > 0 && (
               <div className="bg-red-950/20 border border-red-900/50 p-2 rounded mt-2 text-xs flex flex-col gap-2">
                  <div className="text-red-400 font-semibold flex flex-row items-center gap-1"><AlertTriangle size={14} /> {errorCount} clientes fallaron geocodificación:</div>
                  <ul className="list-disc pl-4 text-red-300 max-h-32 overflow-y-auto pr-1">
                     {clients.filter(c => c.status === 'error').map((c, i) => (
                        <li key={i} className="py-0.5 border-b border-red-900/30 last:border-0">{c.address}</li>
                     ))}
                  </ul>
               </div>
            )}
          </section>
        )}

        {/* Config */}
        <section className="space-y-3 pt-2">
           <h2 className="text-base font-semibold text-gray-200 flex items-center gap-2">
             <Settings size={18} className="text-gray-400" />
             Configuración Visual
           </h2>
           <div className="space-y-3 bg-gray-900/50 p-3 rounded-md border border-gray-800">
             <div className="flex justify-between items-center">
               <label className="text-gray-400 text-xs w-28">Radio (metros):</label>
               <input 
                 type="number" min="10" max="2000" step="10"
                 value={config.coverageRadius} 
                 onChange={e => setConfig({...config, coverageRadius: parseInt(e.target.value) || 100})} 
                 className="w-20 bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white font-mono text-xs focus:border-brand-blue outline-none transition-colors"
               />
             </div>
             <div className="flex justify-between items-center">
               <label className="text-gray-400 text-xs w-28">Ciudad para API:</label>
               <input 
                 type="text"
                 value={config.cityStr} 
                 onChange={e => setConfig({...config, cityStr: e.target.value})} 
                 className="flex-1 bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs focus:border-brand-blue outline-none transition-colors"
               />
             </div>
             
             <div className="pt-2 flex justify-between gap-2 border-t border-gray-800/50 mt-2">
                <label className="flex items-center justify-center gap-2 text-gray-300 text-xs cursor-pointer bg-gray-800/50 hover:bg-gray-800 px-2 py-1.5 rounded w-full border border-gray-700 transition-colors">
                  <input type="checkbox" checked={config.showCircles} onChange={e => setConfig({...config, showCircles: e.target.checked})} className="accent-brand-red w-3 h-3" />
                  Círculos
                </label>
                <label className="flex items-center justify-center gap-2 text-gray-300 text-xs cursor-pointer bg-gray-800/50 hover:bg-gray-800 px-2 py-1.5 rounded w-full border border-gray-700 transition-colors">
                  <input type="checkbox" checked={config.showLines} onChange={e => setConfig({...config, showLines: e.target.checked})} className="accent-brand-blue w-3 h-3" />
                  Líneas
                </label>
             </div>
           </div>
        </section>

      </div>
      
      {/* Footer Exports */}
      <div className="p-4 flex flex-col gap-2 bg-gray-900 border-t border-gray-800 shadow-[0_-4px_10px_rgba(0,0,0,0.2)]">
         <div className="flex gap-2">
           <button 
              onClick={onExportCSV}
              disabled={naps.length === 0}
              className="flex-1 flex items-center justify-center gap-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white py-2 rounded-md transition-colors shadow-md text-[10px] font-bold"
            >
              <Download size={14} /> CSV
           </button>
           <button 
              onClick={onExportJSON}
              disabled={naps.length === 0 || clients.length === 0}
              className="flex-1 flex items-center justify-center gap-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white py-2 rounded-md transition-colors shadow-md text-[10px] font-bold"
            >
              <Download size={14} /> JSON
           </button>
           <button 
              onClick={onExportKML}
              disabled={naps.length === 0 && (!olt)}
              className="flex-1 flex items-center justify-center gap-1 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 text-white py-2 rounded-md transition-colors shadow-md text-[10px] font-bold"
            >
              <Map size={14} /> KML
           </button>
         </div>
         <button 
            onClick={onExportImage}
            className="w-full flex items-center justify-center gap-2 bg-brand-blue hover:bg-blue-600 text-white py-2 rounded-md transition-colors shadow-md text-xs font-bold"
          >
            <Image size={16} /> Exportar Mapa PNG/PDF
         </button>
      </div>
    </aside>
  );
}
