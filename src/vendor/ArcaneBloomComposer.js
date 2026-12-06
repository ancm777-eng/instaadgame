// =============================================================================
// src/vendor/ArcaneBloomComposer.js
// Lightweight Half-Res Selective HDR Threshold Bloom Composer for Three.js r128
// WebGL1 / GLSL ES 1.00 compatible, with automatic fallback rendering.
// =============================================================================

(function () {
  "use strict";

  const FULLSCREEN_VERT = [
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = uv;",
    "  gl_Position = vec4(position.xy, 0.0, 1.0);",
    "}",
  ].join("\n");

  const BRIGHT_PASS_FRAG = [
    "uniform sampler2D tDiffuse;",
    "uniform float uThreshold;",
    "uniform float uKnee;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec4 col = texture2D(tDiffuse, vUv);",
    "  float lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));",
    "  float soft = lum - uThreshold + uKnee;",
    "  soft = clamp(soft, 0.0, 2.0 * uKnee);",
    "  soft = (soft * soft) / max(0.0001, 4.0 * uKnee);",
    "  float contrib = max(soft, lum - uThreshold) / max(lum, 0.0001);",
    "  contrib = clamp(contrib, 0.0, 1.5);",
    "  gl_FragColor = vec4(col.rgb * contrib, 1.0);",
    "}",
  ].join("\n");

  const BLUR_9TAP_FRAG = [
    "uniform sampler2D tDiffuse;",
    "uniform vec2 uTexelOffset;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;",
    "  sum += texture2D(tDiffuse, vUv + uTexelOffset * 1.384615).rgb * 0.316216;",
    "  sum += texture2D(tDiffuse, vUv - uTexelOffset * 1.384615).rgb * 0.316216;",
    "  sum += texture2D(tDiffuse, vUv + uTexelOffset * 3.230769).rgb * 0.070270;",
    "  sum += texture2D(tDiffuse, vUv - uTexelOffset * 3.230769).rgb * 0.070270;",
    "  gl_FragColor = vec4(sum, 1.0);",
    "}",
  ].join("\n");

  const COMPOSITE_FRAG = [
    "uniform sampler2D tScene;",
    "uniform sampler2D tBloom;",
    "uniform float uStrength;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec3 baseCol = texture2D(tScene, vUv).rgb;",
    "  vec3 bloomCol = texture2D(tBloom, vUv).rgb;",
    "  vec3 col = baseCol + bloomCol * uStrength;",
    "  vec3 excess = max(vec3(0.0), col - vec3(0.88));",
    "  col = min(col, vec3(0.88)) + excess / (vec3(1.0) + excess * 0.85);",
    "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);",
    "}",
  ].join("\n");

  class ArcaneBloomComposer {
    constructor(renderer, scene, camera, opts = {}) {
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.threshold = opts.threshold != null ? opts.threshold : 0.84;
      this.strength = opts.strength != null ? opts.strength : 0.38;
      this.radius = opts.radius != null ? opts.radius : 0.45;
      this.isMobile =
        opts.isMobile != null
          ? Boolean(opts.isMobile)
          : /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
              (typeof navigator !== "undefined" && navigator.userAgent) || ""
            ) ||
            (typeof navigator !== "undefined" &&
              navigator.maxTouchPoints > 1 &&
              typeof window !== "undefined" &&
              window.innerWidth <= 1024);
      this.bloomScale = this.isMobile ? 0.25 : 0.5;
      this._slowFrames = 0;
      this._lastFrameTs = 0;
      this.enabled = Boolean(renderer && scene && camera && typeof THREE !== "undefined");

      if (!this.enabled) return;

      const size = new THREE.Vector2();
      renderer.getSize(size);
      const pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
      const w = Math.max(1, Math.floor((size.x || 390) * pr));
      const h = Math.max(1, Math.floor((size.y || 844) * pr));
      const hw = Math.max(1, Math.floor(w * this.bloomScale));
      const hh = Math.max(1, Math.floor(h * this.bloomScale));

      this.rtScene = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
      });

      this.rtPing = new THREE.WebGLRenderTarget(hw, hh, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        stencilBuffer: false,
      });

      this.rtPong = new THREE.WebGLRenderTarget(hw, hh, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        stencilBuffer: false,
      });

      this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quadScene = new THREE.Scene();
      this.quadGeo = new THREE.PlaneGeometry(2, 2);

      this.matBright = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uThreshold: { value: this.threshold },
          uKnee: { value: 0.18 },
        },
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: BRIGHT_PASS_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });

      this.matBlur = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uTexelOffset: { value: new THREE.Vector2(1 / hw, 0) },
        },
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: BLUR_9TAP_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });

      this.matComposite = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          uStrength: { value: this.strength },
        },
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: COMPOSITE_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });

      this.quadMesh = new THREE.Mesh(this.quadGeo, this.matBright);
      this.quadMesh.frustumCulled = false;
      this.quadScene.add(this.quadMesh);

      this._halfW = hw;
      this._halfH = hh;
    }

    setSize(width, height, pixelRatio = 1) {
      if (!this.enabled) return;
      const pr = Math.max(1, pixelRatio || 1);
      const w = Math.max(1, Math.floor((width || 390) * pr));
      const h = Math.max(1, Math.floor((height || 844) * pr));
      const hw = Math.max(1, Math.floor(w * this.bloomScale));
      const hh = Math.max(1, Math.floor(h * this.bloomScale));
      this._halfW = hw;
      this._halfH = hh;
      if (this.rtScene) this.rtScene.setSize(w, h);
      if (this.rtPing) this.rtPing.setSize(hw, hh);
      if (this.rtPong) this.rtPong.setSize(hw, hh);
    }

    render() {
      if (!this.enabled) {
        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
        }
        return;
      }

      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (this._lastFrameTs > 0) {
        const frameDt = now - this._lastFrameTs;
        if (frameDt > 42 && frameDt < 1000) {
          this._slowFrames++;
          if (this._slowFrames >= 10) {
            this.enabled = false;
            this.renderer.setRenderTarget(null);
            this.dispose();
            this.renderer.render(this.scene, this.camera);
            return;
          }
        } else if (frameDt <= 42) {
          this._slowFrames = 0;
        }
      }
      this._lastFrameTs = now;

      const r = this.renderer;
      try {
        // Pass 1: Render main 3D scene to rtScene
        r.setRenderTarget(this.rtScene);
        r.clear();
        r.render(this.scene, this.camera);

        // Pass 2: Bright Pass (Threshold luminance extraction -> rtPing)
        this.matBright.uniforms.tDiffuse.value = this.rtScene.texture;
        this.matBright.uniforms.uThreshold.value = this.threshold;
        this.quadMesh.material = this.matBright;
        r.setRenderTarget(this.rtPing);
        r.render(this.quadScene, this.quadCamera);

        // Pass 3 & 4: Separable 9-Tap Blur (H: rtPing -> rtPong, V: rtPong -> rtPing)
        const spread = 1.0 + this.radius * 0.9;
        this.quadMesh.material = this.matBlur;

        this.matBlur.uniforms.tDiffuse.value = this.rtPing.texture;
        this.matBlur.uniforms.uTexelOffset.value.set(spread / this._halfW, 0);
        r.setRenderTarget(this.rtPong);
        r.render(this.quadScene, this.quadCamera);

        this.matBlur.uniforms.tDiffuse.value = this.rtPong.texture;
        this.matBlur.uniforms.uTexelOffset.value.set(0, spread / this._halfH);
        r.setRenderTarget(this.rtPing);
        r.render(this.quadScene, this.quadCamera);

        // Pass 5: Composite rtScene + blurred rtPing to screen
        this.matComposite.uniforms.tScene.value = this.rtScene.texture;
        this.matComposite.uniforms.tBloom.value = this.rtPing.texture;
        this.matComposite.uniforms.uStrength.value = this.strength;
        this.quadMesh.material = this.matComposite;
        r.setRenderTarget(null);
        r.render(this.quadScene, this.quadCamera);
      } catch (err) {
        this.enabled = false;
        r.setRenderTarget(null);
        r.render(this.scene, this.camera);
      }
    }

    dispose() {
      if (this.rtScene) this.rtScene.dispose();
      if (this.rtPing) this.rtPing.dispose();
      if (this.rtPong) this.rtPong.dispose();
      if (this.quadGeo) this.quadGeo.dispose();
      if (this.matBright) this.matBright.dispose();
      if (this.matBlur) this.matBlur.dispose();
      if (this.matComposite) this.matComposite.dispose();
    }
  }

  window.ArcaneBloomComposer = ArcaneBloomComposer;
})();
