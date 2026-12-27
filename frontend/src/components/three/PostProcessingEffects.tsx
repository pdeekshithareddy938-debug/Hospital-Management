import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as THREE from 'three';

const SubtleOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAberration: { value: 0.00085 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAberration;
    varying vec2 vUv;
    void main() {
      vec2 offset = (vUv - 0.5) * uAberration;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      float dist = length(vUv - 0.5);
      float vignette = smoothstep(1.05, 0.42, dist);
      gl_FragColor = vec4(vec3(r, g, b) * mix(0.86, 1.0, vignette), 1.0);
    }
  `,
};

export function PostProcessingEffects({ enabled }: { enabled: boolean }) {
  const { gl, scene, camera, size } = useThree();

  const { composer, bloomPass } = useMemo(() => {
    const scale = 0.7;
    const w = Math.max(1, Math.floor(size.width * scale));
    const h = Math.max(1, Math.floor(size.height * scale));
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    const comp = new EffectComposer(gl, rt);
    comp.setPixelRatio(1);
    comp.setSize(w, h);

    const renderPass = new RenderPass(scene, camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.3, 0.92);
    const optics = new ShaderPass(SubtleOpticsShader);
    const output = new OutputPass();

    comp.addPass(renderPass);
    comp.addPass(bloom);
    comp.addPass(optics);
    comp.addPass(output);
    return { composer: comp, bloomPass: bloom };
  }, [gl, scene, camera]);

  useEffect(() => {
    const scale = 0.7;
    const w = Math.max(1, Math.floor(size.width * scale));
    const h = Math.max(1, Math.floor(size.height * scale));
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  }, [size.width, size.height, composer, bloomPass]);

  useEffect(() => {
    return () => {
      composer.dispose();
    };
  }, [composer]);

  useFrame(() => {
    if (enabled) {
      composer.render();
    } else {
      gl.render(scene, camera);
    }
  }, 1);

  return null;
}
