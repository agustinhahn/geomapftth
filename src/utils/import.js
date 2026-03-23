export function parseKMLToProject(kmlText) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(kmlText, "text/xml");
  
  const placemarks = Array.from(xmlDoc.getElementsByTagName("Placemark"));
  const extractedNaps = [];
  const extractedClients = [];
  let extractedOlt = null;

  placemarks.forEach(p => {
    const nameNode = p.getElementsByTagName("name")[0];
    const name = nameNode ? nameNode.textContent : "";
    
    const pointNode = p.getElementsByTagName("Point")[0];
    if (pointNode) {
      const coordsNode = pointNode.getElementsByTagName("coordinates")[0];
      if (coordsNode) {
        const coordsStr = coordsNode.textContent.trim();
        const [lng, lat] = coordsStr.split(',').map(Number);
        
        if (!isNaN(lat) && !isNaN(lng)) {
          if (name === "Cabecera OLT") {
            extractedOlt = { lat, lng };
          } else if (name.startsWith("NAP ")) {
            const id = parseInt(name.replace("NAP ", ""));
            extractedNaps.push({ id, lat, lng, clientsInRadius: 0, clientsTotal: 0 });
          } else if (!name.startsWith("Fibra")) {
             extractedClients.push({
               id: `imported-${Date.now()}-${Math.random()}`,
               address: name,
               status: 'manual', // Lock it so it doesn't try geocoding if user adds more later
               lat, lng,
               isCovered: false,
               distanceToNap: Infinity,
               assignedNapId: null
             });
          }
        }
      }
    }
  });

  return {
    naps: extractedNaps,
    clients: extractedClients,
    olt: extractedOlt
  };
}
