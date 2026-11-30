import * as THREE from 'three';

export const EarthDayNightShader = {
  uniforms: {
    dayTexture: { value: null as THREE.Texture | null },
    nightTexture: { value: null as THREE.Texture | null },
    specularTexture: { value: null as THREE.Texture | null },
    normalTexture: { value: null as THREE.Texture | null },
    sunDirection: { value: new THREE.Vector3(1, 0, 0) },
    sunColor: { value: new THREE.Color(0xfff8ee) },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPosition;

    void main() {
      vUv = uv;
      vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
      vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D dayTexture;
    uniform sampler2D nightTexture;
    uniform sampler2D specularTexture;
    uniform sampler2D normalTexture;
    uniform vec3 sunDirection;
    uniform vec3 sunColor;

    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPosition;

    void main() {
      vec3 worldNorm = normalize(vWorldNormal);
      vec3 sunDir = normalize(sunDirection);
      vec3 worldViewDir = normalize(cameraPosition - vWorldPosition);

      // Dot product in WORLD coordinates between surface normal and Sun direction:
      float nDotL = dot(worldNorm, sunDir);

      // Smooth atmospheric Day/Night terminator transition [-0.08 to +0.08]
      float dayFactor = smoothstep(-0.08, 0.08, nDotL);

      // 1. Daylight Blue Marble surface with direct solar diffuse lighting
      vec4 dayColor = texture2D(dayTexture, vUv);
      if (dayColor.a < 0.05 || (dayColor.r < 0.02 && dayColor.g < 0.02 && dayColor.b < 0.02)) {
        dayColor = vec4(0.08, 0.24, 0.48, 1.0);
      }
      float diffuse = max(0.06, nDotL);
      vec3 daySurface = dayColor.rgb * sunColor * (0.2 + 0.8 * diffuse);

      // 2. Subtle, natural ocean water sheen (tight falloff)
      vec4 specularMap = texture2D(specularTexture, vUv);
      vec3 halfVector = normalize(sunDir + worldViewDir);
      float specAngle = max(0.0, dot(worldNorm, halfVector));
      float subtleOceanSheen = pow(specAngle, 64.0) * specularMap.r * 0.35 * dayFactor;

      // 3. Twilight / Sunrise / Sunset golden glow along the terminator line
      float terminatorBand = exp(-pow(nDotL * 12.0, 2.0));
      vec3 twilightGlow = vec3(1.0, 0.42, 0.12) * terminatorBand * 0.35;

      // 4. Night City Lights (glowing golden clusters on the dark side of Earth)
      vec4 nightColor = texture2D(nightTexture, vUv);
      vec3 nightCityLights = nightColor.rgb * vec3(1.3, 1.15, 0.8) * 3.8 * (1.0 - dayFactor);

      // 5. Dark space unlit night oceans and continents
      vec3 nightBackground = dayColor.rgb * vec3(0.008, 0.015, 0.035) * (1.0 - dayFactor);

      // 6. Atmospheric Rayleigh limb scattering
      float fresnel = pow(1.0 - max(0.0, dot(worldNorm, worldViewDir)), 3.2);
      vec3 atmosphereRim = mix(vec3(0.02, 0.08, 0.22), vec3(0.12, 0.65, 1.0), dayFactor) * fresnel * 0.75;

      // Composite final Earth surface radiance
      vec3 finalColor = mix(nightCityLights + nightBackground, daySurface + twilightGlow, dayFactor);
      finalColor += vec3(subtleOceanSheen);
      finalColor += atmosphereRim;

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `,
};
