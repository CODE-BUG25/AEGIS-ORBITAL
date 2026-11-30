import * as THREE from 'three';

/**
 * Astronomical Solar Position & GMST Calculations (IAU-82 / Vallado)
 */
export function getJulianDate(date: Date): number {
  const time = date.getTime();
  return time / 86400000 + 2440587.5;
}

export function getGMSTDegrees(date: Date): number {
  const jd = getJulianDate(date);
  const d = jd - 2451545.0;
  let gmst = 280.46061837 + 360.98564736629 * d;
  gmst = ((gmst % 360) + 360) % 360;
  return gmst;
}

export function getSubsolarCoordinates(date: Date): {
  lat: number;
  lon: number;
  sunVector: THREE.Vector3;
  ra: number;
  dec: number;
} {
  const jd = getJulianDate(date);
  const d = jd - 2451545.0;

  // Mean anomaly of the Sun
  const g = ((357.529 + 0.98560028 * d) % 360) * (Math.PI / 180);
  // Mean longitude of the Sun
  const q = ((280.459 + 0.98564736 * d) % 360) * (Math.PI / 180);
  // Geocentric apparent ecliptic longitude
  const l = q + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * (Math.PI / 180);

  // Obliquity of the ecliptic
  const e = (23.439 - 0.00000036 * d) * (Math.PI / 180);

  // Right ascension and declination in celestial inertial frame
  const sinDec = Math.sin(e) * Math.sin(l);
  const dec = Math.asin(sinDec); // Solar declination [-23.44°, +23.44°]
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));

  // Greenwich Mean Sidereal Time in radians
  const gmstRad = getGMSTDegrees(date) * (Math.PI / 180);

  // Subsolar longitude on Earth surface
  let lon = ra - gmstRad;
  lon = Math.atan2(Math.sin(lon), Math.cos(lon)); // Wrap [-PI, PI]

  const latDeg = dec * (180 / Math.PI);
  const lonDeg = lon * (180 / Math.PI);

  // 3D Sun direction vector in inertial celestial coordinates
  const sunDistance = 45.0;
  const x = sunDistance * Math.cos(dec) * Math.cos(ra);
  const y = sunDistance * Math.sin(dec);
  const z = -sunDistance * Math.cos(dec) * Math.sin(ra);

  return {
    lat: latDeg,
    lon: lonDeg,
    sunVector: new THREE.Vector3(x, y, z),
    ra,
    dec,
  };
}
