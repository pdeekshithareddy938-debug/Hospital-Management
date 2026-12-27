import * as THREE from 'three';

export function createFresnelGlassMaterial(color = '#60A5FA', opacity = 0.24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uRimColor: { value: new THREE.Color('#E0F2FE') },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uRimColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float fresnel = pow(1.0 - max(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0), 2.3);
        float refractionTint = 0.04 * sin(vUv.x * 24.0 + uTime * 0.9) + 0.04 * cos(vUv.y * 32.0 - uTime * 1.1);
        vec3 col = mix(uColor, uRimColor, clamp(fresnel * 0.85 + refractionTint, 0.0, 1.0));
        float alpha = clamp(uOpacity * 0.42 + fresnel * 0.44, 0.06, 0.62);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createHolographicOutlineMaterial(color = '#22D3EE'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uActive: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uActive;
      varying vec2 vUv;
      void main() {
        float edgeX = min(vUv.x, 1.0 - vUv.x);
        float edgeY = min(vUv.y, 1.0 - vUv.y);
        float border = smoothstep(0.032, 0.0, min(edgeX, edgeY));
        float scan = smoothstep(0.04, 0.0, abs(fract(vUv.y * 1.5 - uTime * 0.5) - 0.5)) * 0.25;
        float alpha = (border * 0.72 + scan * 0.35) * uActive;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.75));
      }
    `,
  });
}

export function createLightBeamMaterial(color = '#38BDF8', intensity = 0.14): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vPosView = mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      void main() {
        float verticalFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float viewDot = abs(dot(normalize(vNormalView), normalize(-vPosView)));
        float edgeFade = pow(viewDot, 1.8);
        float shimmer = 0.88 + 0.12 * sin(uTime * 1.0 + vUv.y * 6.28);
        float alpha = verticalFade * edgeFade * uIntensity * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function createDataFlowMaterial(color = '#06B6D4', speed = 0.85): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uPulseColor: { value: new THREE.Color('#E0F2FE') },
      uTime: { value: 0 },
      uSpeed: { value: speed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uPulseColor;
      uniform float uTime;
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        float flow = fract(vUv.x * 3.0 - uTime * uSpeed);
        float packet = smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.18, 0.45, flow));
        vec3 col = mix(uColor * 0.6, uPulseColor, packet);
        float alpha = 0.25 + packet * 0.7;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createScanRingMaterial(color = '#38BDF8'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float wave = smoothstep(0.03, 0.0, abs(fract(r * 2.4 - uTime * 0.28) - 0.5));
        float outerRing = smoothstep(0.02, 0.0, abs(r - 0.94));
        float fade = (1.0 - smoothstep(0.4, 1.0, r));
        float alpha = (wave * 0.22 + outerRing * 0.42) * fade;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function createMedicalParticleMaterial(pixelRatio = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColorA: { value: new THREE.Color('#38BDF8') },
      uColorB: { value: new THREE.Color('#818CF8') },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aMix;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vMix;
      varying float vAlpha;
      void main() {
        vMix = aMix;
        vec3 pos = position;
        pos.y += sin(uTime * 0.42 + position.x * 0.35) * 0.25;
        pos.x += cos(uTime * 0.32 + position.z * 0.35) * 0.16;
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((32.0 * aScale * uPixelRatio) / max(-mvPosition.z, 1.8), 1.2, 8.5);
        vAlpha = smoothstep(55.0, 6.0, -mvPosition.z) * 0.65;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vMix;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col, glow * vAlpha);
      }
    `,
  });
}
