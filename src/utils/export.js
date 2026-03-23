export function exportToCSV(naps, clients) {
  // nap_id,nap_lat,nap_lng,cliente_direccion,cliente_lat,cliente_lng,distancia_metros,dentro_cobertura
  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent += "nap_id,nap_lat,nap_lng,cliente_direccion,cliente_lat,cliente_lng,distancia_metros,dentro_cobertura\n";

  clients.forEach(client => {
    if (client.status === 'ok' || client.status === 'manual') {
      const nap = naps.find(n => n.id === client.assignedNapId);
      if (nap) {
        const row = [
          nap.id,
          nap.lat,
          nap.lng,
          `"${client.address.replace(/"/g, '""')}"`,
          client.lat,
          client.lng,
          client.distanceToNap.toFixed(1),
          client.isCovered
        ].join(",");
        csvContent += row + "\n";
      }
    }
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "ftth_plan.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToJSON(naps, clients, config) {
  const data = {
    metadata: { config },
    naps,
    clients
  };
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
  const link = document.createElement("a");
  link.setAttribute("href", dataStr);
  link.setAttribute("download", "ftth_plan.json");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToKML(naps, clients, olt, fiberEdges) {
  let kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>FTTH Planner Pro Export</name>
    <Style id="oltStyle"><IconStyle><color>ffea3393</color><scale>1.5</scale></IconStyle></Style>
    <Style id="napStyle"><IconStyle><color>ff4444ef</color><scale>1.2</scale></IconStyle></Style>
    <Style id="clientCoveredStyle"><IconStyle><color>ff5ec522</color><scale>0.6</scale></IconStyle></Style>
    <Style id="clientUncoveredStyle"><IconStyle><color>fff6823b</color><scale>0.6</scale></IconStyle></Style>
    <Style id="fiber24FStyle"><LineStyle><color>ff0088ff</color><width>4</width></LineStyle></Style>
    <Style id="fiber8FStyle"><LineStyle><color>ffff0000</color><width>2</width></LineStyle></Style>
  `;

  if (olt) {
    kml += `<Placemark><name>Cabecera OLT</name><styleUrl>#oltStyle</styleUrl><Point><coordinates>${olt.lng},${olt.lat},0</coordinates></Point></Placemark>\n`;
  }

  naps.forEach(nap => {
    kml += `<Placemark><name>NAP ${nap.id}</name><description>Cubiertos: ${nap.clientsInRadius}</description><styleUrl>#napStyle</styleUrl><Point><coordinates>${nap.lng},${nap.lat},0</coordinates></Point></Placemark>\n`;
  });

  clients.forEach(client => {
    if (client.lat && client.lng && (client.status === 'ok' || client.status === 'manual')) {
      const address = client.address.replace(/&/g, '&amp;');
      const desc = client.isCovered ? 'Cubierto (NAP ' + client.assignedNapId + ')' : 'No cubierto';
      const style = client.isCovered ? '#clientCoveredStyle' : '#clientUncoveredStyle';
      kml += `<Placemark><name>${address}</name><description>${desc}</description><styleUrl>${style}</styleUrl><Point><coordinates>${client.lng},${client.lat},0</coordinates></Point></Placemark>\n`;
    }
  });

  if (fiberEdges) {
    fiberEdges.forEach((edge, idx) => {
      kml += `<Placemark><name>Fibra ${edge.type}</name><description>Distancia: ${Math.round(edge.distance)}m</description><styleUrl>${edge.type === '24F' ? '#fiber24FStyle' : '#fiber8FStyle'}</styleUrl><LineString><coordinates>${edge.from.lng},${edge.from.lat},0 ${edge.to.lng},${edge.to.lat},0</coordinates></LineString></Placemark>\n`;
    });
  }

  kml += `  </Document>\n</kml>`;

  const blob = new Blob([kml], { type: "application/vnd.google-earth.kml+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "ftth_plan.kml");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
