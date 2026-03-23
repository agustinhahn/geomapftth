import { getHaversineDistance } from "./distance";

// Selects initial centroids using K-Means++ algorithm
function initCentroidsKMeansPlusPlus(points, k) {
  if (k <= 0) return [];
  
  // 1. Choose first centroid randomly
  let centroids = [points[Math.floor(Math.random() * points.length)]];
  
  // 2. Choose the remaining k-1 centroids
  for (let c = 1; c < k; c++) {
    let distances = [];
    let sumDistances = 0;
    
    // Calculate distance squared to the nearest existing centroid for each point
    for (let point of points) {
      let minSqDist = Infinity;
      for (let centroid of centroids) {
        const dist = getHaversineDistance(point.lat, point.lng, centroid.lat, centroid.lng);
        minSqDist = Math.min(minSqDist, dist * dist);
      }
      distances.push(minSqDist);
      sumDistances += minSqDist;
    }
    
    // Choose next centroid proportionally to D^2
    let threshold = Math.random() * sumDistances;
    let runningSum = 0;
    for (let i = 0; i < points.length; i++) {
        runningSum += distances[i];
        if (runningSum >= threshold) {
            centroids.push(points[i]);
            break;
        }
    }
    // Guard: if numerical precision issue causes no centroid to be picked, pick last one.
    if (centroids.length === c) {
        centroids.push(points[points.length - 1]);
    }
  }
  return centroids;
}

export function performKMeans(clients, k, maxIterations = 150) {
  if (clients.length === 0) return { centroids: [], assignments: [], kMeansComplete: true };
  if (k > clients.length) k = clients.length; // Adjust K if there are less clients than NAPs

  // Ensure clients have lat/lng
  const validClients = clients.filter(c => c.lat !== undefined && c.lng !== undefined && !isNaN(c.lat) && !isNaN(c.lng));
  if (validClients.length === 0) return { centroids: [], assignments: [], kMeansComplete: true };

  // Generate initial centroids using K-Means++
  let centroids = initCentroidsKMeansPlusPlus(validClients, k);
  let assignments = new Array(validClients.length).fill(-1);
  let hasChanged = true;
  let iteration = 0;

  while (hasChanged && iteration < maxIterations) {
    hasChanged = false;
    iteration++;

    // 1. Assign each client to the nearest centroid using Haversine
    let clusters = Array.from({ length: k }, () => []);
    
    for (let i = 0; i < validClients.length; i++) {
      let client = validClients[i];
      let minDist = Infinity;
      let clusterIndex = 0;

      for (let j = 0; j < k; j++) {
        let dist = getHaversineDistance(client.lat, client.lng, centroids[j].lat, centroids[j].lng);
        if (dist < minDist) {
          minDist = dist;
          clusterIndex = j;
        }
      }

      if (assignments[i] !== clusterIndex) {
        hasChanged = true;
        assignments[i] = clusterIndex;
      }
      clusters[clusterIndex].push({ point: client, index: i });
    }

    // 2. Update centroids
    for (let j = 0; j < k; j++) {
      if (clusters[j].length === 0) {
        // Handle empty cluster: Reassign it to the point furthest away from its current cluster
        // To simplify, find the cluster with most points, and take the point furthest from its centroid
        let largestClusterIdx = 0;
        let largestSize = 0;
        for (let c = 0; c < k; c++) {
            if (clusters[c].length > largestSize) {
                largestSize = clusters[c].length;
                largestClusterIdx = c;
            }
        }
        
        let furthestPoint = null;
        let maxDist = -1;
        for (let item of clusters[largestClusterIdx]) {
           let dist = getHaversineDistance(item.point.lat, item.point.lng, centroids[largestClusterIdx].lat, centroids[largestClusterIdx].lng);
           if (dist > maxDist) {
              maxDist = dist;
              furthestPoint = item.point;
           }
        }
        
        if (furthestPoint) {
            centroids[j] = { lat: furthestPoint.lat, lng: furthestPoint.lng };
            hasChanged = true; // Force another round to settle
        }
      } else {
        // Calculate the mean of the coordinates (Simple mean for small area over earth is acceptable for Rosario bounding box)
        let sumLat = 0;
        let sumLng = 0;
        for (const item of clusters[j]) {
          sumLat += item.point.lat;
          sumLng += item.point.lng;
        }
        centroids[j] = {
          lat: sumLat / clusters[j].length,
          lng: sumLng / clusters[j].length
        };
      }
    }
  }

  // Format the output
  const resultCentroids = centroids.map((c, i) => ({
    id: i + 1,
    lat: c.lat,
    lng: c.lng
  }));

  return { centroids: resultCentroids, assignments, kMeansComplete: true };
}
