// =============================================================================
// src/asset-preloader.js - Preload & Decode All Bundled Textures Before Play
// Handles COC_TEXTURES_BUNDLE, VFX_BUNDLE, and ASSET_DATA_URLS with HiDPI
// anisotropy, sRGB color management, and cached flipped-X sprite textures.
// =============================================================================
(function () {
  "use strict";

  const LINEAR_COC_KEYS = new Set([
    "coc_contact_ao",
    "coc_contact_ao_rect",
    "coc_stone_bump",
    "coc_wood_bump",
  ]);

  const TILEABLE_SPRITE_KEYS = new Set(["meadow_tile", "timber_plank_tile"]);

  const _cocCache = new Map();
  const _vfxCache = new Map();
  const _spriteCache = new Map();
  let _maxAnisotropy = 1;
  let _preloadPromise = null;

  function applyColorSpace(tex, isLinear) {
    if (!tex || typeof THREE === "undefined" || isLinear) return;
    if (THREE.SRGBColorSpace !== undefined && "colorSpace" in tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding !== undefined && "encoding" in tex) {
      tex.encoding = THREE.sRGBEncoding;
    }
  }

  function configureTexture(tex, { isLinear = false, repeat = false, anisotropy = _maxAnisotropy } = {}) {
    if (!tex || typeof THREE === "undefined") return tex;
    applyColorSpace(tex, isLinear);
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if ("anisotropy" in tex && anisotropy > 1) {
      tex.anisotropy = anisotropy;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function loadImageFromSrc(src) {
    return new Promise((resolve) => {
      if (typeof Image !== "function") {
        resolve(null);
        return;
      }
      const img = new Image();
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok ? img : null);
      };
      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(() => done(true), () => done(true));
        } else {
          done(true);
        }
      };
      img.onerror = () => done(false);
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        if (typeof img.decode === "function") {
          img.decode().then(() => done(true), () => done(true));
        } else {
          done(true);
        }
      }
    });
  }

  function preloadAll(onProgress) {
    if (_preloadPromise) return _preloadPromise;

    const cocBundle = (typeof window !== "undefined" && window.COC_TEXTURES_BUNDLE) || {};
    const vfxBundle = (typeof window !== "undefined" && window.VFX_BUNDLE) || {};
    const spriteBundle = (typeof window !== "undefined" && window.ASSET_DATA_URLS) || {};

    const tasks = [];
    for (const key of Object.keys(cocBundle)) {
      tasks.push({ kind: "coc", key, src: cocBundle[key] });
    }
    for (const key of Object.keys(vfxBundle)) {
      tasks.push({ kind: "vfx", key, src: vfxBundle[key] });
    }
    for (const key of Object.keys(spriteBundle)) {
      tasks.push({ kind: "sprite", key, src: spriteBundle[key] });
    }

    const total = tasks.length;
    if (total === 0 || typeof THREE === "undefined") {
      if (typeof onProgress === "function") onProgress(0, 0, 100);
      _preloadPromise = Promise.resolve({ loaded: 0, total: 0 });
      return _preloadPromise;
    }

    let loaded = 0;
    const emitProgress = () => {
      loaded++;
      if (typeof onProgress === "function") {
        const pct = Math.min(100, Math.round((loaded / total) * 100));
        onProgress(loaded, total, pct);
      }
    };

    _preloadPromise = Promise.all(
      tasks.map(async (t) => {
        const img = await loadImageFromSrc(t.src);
        if (img) {
          const tex = new THREE.Texture(img);
          if (t.kind === "coc") {
            const isLinear = LINEAR_COC_KEYS.has(t.key);
            configureTexture(tex, { isLinear, repeat: !isLinear });
            _cocCache.set(t.key, tex);
          } else if (t.kind === "vfx") {
            configureTexture(tex, { isLinear: false, repeat: t.key === "plasma_noise" });
            _vfxCache.set(t.key, tex);
          } else {
            configureTexture(tex, { isLinear: false, repeat: TILEABLE_SPRITE_KEYS.has(t.key) });
            _spriteCache.set(t.key, tex);
          }
        }
        emitProgress();
      })
    ).then(() => ({ loaded, total }));

    return _preloadPromise;
  }

  function attachRenderer(renderer) {
    if (!renderer || !renderer.capabilities || typeof renderer.capabilities.getMaxAnisotropy !== "function") {
      return;
    }
    _maxAnisotropy = Math.min(8, Math.max(1, renderer.capabilities.getMaxAnisotropy()));
    const applyAll = (map) => {
      map.forEach((tex) => {
        if (tex && "anisotropy" in tex) {
          tex.anisotropy = _maxAnisotropy;
          tex.needsUpdate = true;
        }
      });
    };
    applyAll(_cocCache);
    applyAll(_vfxCache);
    applyAll(_spriteCache);
  }

  function getCocTexture(key, repeatX = 1, repeatY = 1) {
    const cacheKey = `${key}:${repeatX}x${repeatY}`;
    if (_cocCache.has(cacheKey)) return _cocCache.get(cacheKey);
    const base = _cocCache.get(key);
    if (!base) return null;
    if (repeatX === 1 && repeatY === 1) return base;
    const cloned = base.clone();
    cloned.wrapS = base.wrapS;
    cloned.wrapT = base.wrapT;
    cloned.repeat.set(repeatX, repeatY);
    if (base.colorSpace) cloned.colorSpace = base.colorSpace;
    if ("anisotropy" in cloned) cloned.anisotropy = _maxAnisotropy;
    cloned.needsUpdate = true;
    _cocCache.set(cacheKey, cloned);
    return cloned;
  }

  function getVfxTexture(key, repeat = false) {
    const cacheKey = repeat ? `${key}:repeat` : key;
    if (_vfxCache.has(cacheKey)) return _vfxCache.get(cacheKey);
    const base = _vfxCache.get(key);
    if (!base) return null;
    if (!repeat || base.wrapS === THREE.RepeatWrapping) return base;
    const cloned = base.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    if (base.colorSpace) cloned.colorSpace = base.colorSpace;
    if ("anisotropy" in cloned) cloned.anisotropy = _maxAnisotropy;
    cloned.needsUpdate = true;
    _vfxCache.set(cacheKey, cloned);
    return cloned;
  }

  function getSpriteTexture(id, flipped = false) {
    const base = _spriteCache.get(id);
    if (!base) return null;
    if (!flipped) return base;
    const flipKey = `${id}:flipX`;
    if (_spriteCache.has(flipKey)) return _spriteCache.get(flipKey);
    const cloned = base.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = base.wrapT;
    cloned.repeat.set(-1, 1);
    cloned.offset.set(1, 0);
    if (base.colorSpace) cloned.colorSpace = base.colorSpace;
    if ("anisotropy" in cloned) cloned.anisotropy = _maxAnisotropy;
    cloned.needsUpdate = true;
    _spriteCache.set(flipKey, cloned);
    return cloned;
  }

  function disposeAll() {
    const disposeMap = (m) => {
      m.forEach((tex) => {
        if (tex && typeof tex.dispose === "function") tex.dispose();
      });
      m.clear();
    };
    disposeMap(_cocCache);
    disposeMap(_vfxCache);
    disposeMap(_spriteCache);
    _preloadPromise = null;
  }

  window.AssetPreloader = {
    preloadAll,
    attachRenderer,
    getCocTexture,
    getVfxTexture,
    getSpriteTexture,
    disposeAll,
  };
})();
