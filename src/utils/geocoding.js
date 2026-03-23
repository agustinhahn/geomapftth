export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends a request to Nominatim with given params, with retry logic.
 */
async function nominatimRequest(params, retries = 2) {
  const queryUrl = new URL('https://nominatim.openstreetmap.org/search');
  queryUrl.searchParams.append('format', 'json');
  queryUrl.searchParams.append('limit', '3'); // Get 3 results
  
  for (const [key, value] of Object.entries(params)) {
    queryUrl.searchParams.append(key, value);
  }

  try {
    const response = await fetch(queryUrl.toString(), {
      headers: {
        'User-Agent': 'FTTH-Planner-Rosario/1.0',
        'Accept-Language': 'es',
      },
    });

    if (response.status === 429) {
      if (retries > 0) {
        await delay(5000);
        return nominatimRequest(params, retries - 1);
      }
      throw new Error('Rate limit (429)');
    }

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (!data || data.length === 0) return null;

    // Pick top result
    return data[0];

  } catch (err) {
    if (retries > 0 && !err.message.includes('HTTP')) {
      await delay(2000);
      return nominatimRequest(params, retries - 1);
    }
    throw err;
  }
}

/**
 * Strips city/province info appended by the user from the address string.
 */
function extractStreet(address) {
  return address
    .replace(/,\s*(rosario|santa fe|argentina)[^,]*/gi, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Parses Argentine "PJE NNN HHH" / "PASAJE NNN HHH" address format.
 * In Rosario, numbered pasajes (e.g. "PJE 525 615") mean:
 *   - Street: Pasaje 525
 *   - House number: 615
 * Returns { streetName, houseNumber } or null if not matching.
 */
function parsePasajeAddress(streetRaw) {
  // Match: PJE / PJE. / PASAJE / PASAJE. optionally followed by dot/space
  // then a street number (NNN), then a house number (HHH)
  // Also handles "N" between: "PJE 529 N 675"
  const match = streetRaw.match(
    /^(?:PJE\.?|PASAJE\.?)\s+(\d+)\s+(?:N\s+)?(\d+)$/i
  );
  if (match) {
    return {
      streetName: `Pasaje ${match[1]}`,
      houseNumber: match[2],
    };
  }
  // Also handle "Pje. NNN HHH" with punctuation
  const match2 = streetRaw.match(
    /^Pje\.\s+(\d+)\s+(?:N\s+)?(\d+)$/i
  );
  if (match2) {
    return {
      streetName: `Pasaje ${match2[1]}`,
      houseNumber: match2[2],
    };
  }
  return null;
}

export async function geocodeAddress(rawAddress, cityStr) {
  const address = extractStreet(rawAddress);
  const upperAddress = address.toUpperCase();

  const parts = cityStr.split(',').map(p => p.trim());
  const city = parts[0] || 'Rosario';
  const state = parts[1] || 'Santa Fe';

  // --- Strategy 1: Detect PJE NNN HHH pattern and use structured/parsed query ---
  const pasaje = parsePasajeAddress(address);
  if (pasaje) {
    // Try structured with housenumber and street
    let result = await nominatimRequest({
      housenumber: pasaje.houseNumber,
      street: pasaje.streetName,
      city,
      state,
    });

    // Fallback: free form with parsed names
    if (!result) {
      result = await nominatimRequest({
        q: `${pasaje.streetName} ${pasaje.houseNumber}, ${city}, ${state}`,
      });
    }

    // Fallback: just the street name in the city (no house number)
    if (!result) {
      result = await nominatimRequest({
        q: `${pasaje.streetName}, ${city}, ${state}`,
      });
    }

    if (result) {
      return {
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon),
        displayName: result.display_name,
      };
    }
    // If still nothing, fall through to generic strategies below
  }

  // --- Strategy 2: Generic structured search ---
  let result = await nominatimRequest({
    street: address,
    city,
    state,
  });

  // --- Strategy 3: Free form with city ---
  if (!result) {
    result = await nominatimRequest({
      q: `${address}, ${city}, ${state}`,
    });
  }

  // --- Strategy 4: Last resort, just address ---
  if (!result) {
    result = await nominatimRequest({
      q: `${address}`,
    });
  }

  if (!result) throw new Error('No encontrado en OpenStreetMap');

  return {
    lat: parseFloat(result.lat),
    lng: parseFloat(result.lon),
    displayName: result.display_name,
  };
}
