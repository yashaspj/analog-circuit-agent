(function () {
  function reducedMotion() {
    return document.body.classList.contains("reduced-motion") ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function eng(v, u) {
    if (v === null || v === undefined || !isFinite(v)) return "n/a";
    if (v === 0) return ("0 " + u).trim();
    const p = [[1e9,"G"],[1e6,"M"],[1e3,"k"],[1,""],[1e-3,"m"],[1e-6,"µ"],[1e-9,"n"],[1e-12,"p"],[1e-15,"f"]];
    for (const [s, x] of p) if (Math.abs(v) >= s) return `${+(v / s).toPrecision(3)} ${x}${u}`.trim();
    return `${v.toPrecision(3)} ${u}`.trim();
  }

  function makeGlowTexture(THREE, colorStr = "0,229,255") {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${colorStr}, 1)`);
    g.addColorStop(0.3, `rgba(${colorStr}, 0.55)`);
    g.addColorStop(0.7, `rgba(${colorStr}, 0.14)`);
    g.addColorStop(1, `rgba(${colorStr}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  function makeHeroBoardTexture(THREE) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#060F24";
    ctx.fillRect(0, 0, 512, 512);
    // Fine silicon wafer grid
    ctx.strokeStyle = "rgba(0, 229, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    // Etched copper/cyan differential trace clusters
    const routes = [
      [[40, 80], [160, 80], [210, 130], [210, 210]],
      [[472, 95], [350, 95], [300, 145], [300, 215]],
      [[40, 420], [150, 420], [195, 375], [195, 300]],
      [[472, 410], [360, 410], [315, 365], [315, 300]],
      [[256, 30], [256, 180]], [[256, 330], [256, 482]],
    ];
    routes.forEach((pts, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? "rgba(0,229,255,0.42)" : "rgba(139,92,246,0.42)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      const [lx, ly] = pts[0];
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, Math.PI * 2); ctx.fill();
    });
    // Gold BGA perimeter array around center
    ctx.fillStyle = "rgba(245, 158, 11, 0.65)";
    for (let x = 188; x <= 324; x += 17) {
      ctx.fillRect(x - 2, 184, 4, 4); ctx.fillRect(x - 2, 324, 4, 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function makeScanShaderMaterial(THREE, cHex = 0x00e5ff) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(cHex) } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main(){
          float scan = fract(uTime * 0.28);
          float d = abs(vUv.x - scan);
          float beam = smoothstep(0.08, 0.0, d) * 0.42;
          float ripple = sin((length(vUv - 0.5) * 26.0) - uTime * 3.5) * 0.5 + 0.5;
          float radial = smoothstep(0.55, 0.1, length(vUv - 0.5)) * ripple * 0.12;
          float alpha = beam + radial;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  function makeSpriteLabel(THREE, text, colorHex = "#00E5FF") {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 64;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(8, 13, 27, 0.86)";
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 10, 240, 44, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#F1F5F9";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 14), 128, 33);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.25, 0.31, 1);
    return sp;
  }

  // ==================== 1. HIGH-ANIMATION 3D MOTHERBOARD HERO ====================
  function mount3DHero(container) {
    if (!container) return () => {};
    let disposed = false, rafId = 0;
    const mouse = { tx: 0, ty: 0, cx: 0, cy: 0, sy: 0, sty: 0 };
    const onMove = e => {
      const rect = container.getBoundingClientRect();
      mouse.tx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
      mouse.ty = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    };
    const onScroll = () => { mouse.sty = Math.min(1, (window.scrollY || 0) / 520); };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    if (typeof window.THREE !== "undefined") {
      const THREE = window.THREE;
      const w = container.clientWidth || 960, h = container.clientHeight || 460;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
      camera.position.set(0, 4.4, 8.6);
      camera.lookAt(0, 0, 0);

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
      container.replaceChildren(renderer.domElement);

      scene.add(new THREE.AmbientLight(0x1e293b, 1.6));
      const keyLight = new THREE.DirectionalLight(0x00e5ff, 2.5);
      keyLight.position.set(5, 8, 5); keyLight.castShadow = true;
      scene.add(keyLight);
      const purpleLight = new THREE.PointLight(0x8b5cf6, 5.5, 22);
      purpleLight.position.set(-4.5, 3.5, -2.5);
      scene.add(purpleLight);
      const blueLight = new THREE.PointLight(0x1677ff, 5.0, 22);
      blueLight.position.set(4.5, 2.8, 3.0);
      scene.add(blueLight);

      // Holographic Floor Grid
      const holoGrid = new THREE.GridHelper(20, 24, 0x00e5ff, 0x1677ff);
      holoGrid.position.y = -2.2;
      holoGrid.material.opacity = 0.18;
      holoGrid.material.transparent = true;
      scene.add(holoGrid);

      // Rotating 3D Motherboard Group
      const boardGroup = new THREE.Group();
      boardGroup.position.set(2.85, -0.35, -0.5);
      boardGroup.rotation.set(0.28, -0.45, 0.04);
      scene.add(boardGroup);

      const heroBoardTop = new THREE.MeshStandardMaterial({ map: makeHeroBoardTexture(THREE), metalness: 0.48, roughness: 0.28 });
      const heroBoardSide = new THREE.MeshStandardMaterial({ color: 0x09132b, metalness: 0.55, roughness: 0.34 });
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.2, 5.4),
        [heroBoardSide, heroBoardSide, heroBoardTop, heroBoardSide, heroBoardSide, heroBoardSide]
      );
      pcb.receiveShadow = true; pcb.castShadow = true;
      boardGroup.add(pcb);
      boardGroup.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(7.24, 0.22, 5.44)),
        new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 })
      ));
      const heroScanMat = makeScanShaderMaterial(THREE, 0x00e5ff);
      const heroScanPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.15, 5.35), heroScanMat);
      heroScanPlane.rotation.x = -Math.PI / 2;
      heroScanPlane.position.y = 0.115;
      boardGroup.add(heroScanPlane);

      // Central AI Processor IC + Levitating Crystalline Core + Dual Gyroscopic Rings
      const icMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.78, roughness: 0.2 });
      const icChip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 1.6), icMat);
      icChip.position.set(0, 0.23, 0); icChip.castShadow = true;
      boardGroup.add(icChip);

      const coreCrystal = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x1677ff, emissiveIntensity: 0.85, metalness: 0.35, roughness: 0.12, transparent: true, opacity: 0.9 })
      );
      coreCrystal.position.set(0, 0.82, 0);
      const coreCage = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.54, 0)),
        new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.85 })
      );
      coreCage.position.set(0, 0.82, 0);
      const glowTexCyan = makeGlowTexture(THREE, "0,229,255");
      const glowTexViolet = makeGlowTexture(THREE, "139,92,246");
      const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexCyan, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.75, depthWrite: false }));
      coreHalo.scale.set(2.3, 2.3, 1);
      coreHalo.position.set(0, 0.82, 0);
      boardGroup.add(coreCrystal, coreCage, coreHalo);

      const gyro1 = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.025, 12, 48),
        new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 })
      );
      gyro1.position.set(0, 0.72, 0);
      const gyro2 = new THREE.Mesh(
        new THREE.TorusGeometry(1.42, 0.02, 12, 48),
        new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.8 })
      );
      gyro2.position.set(0, 0.72, 0);
      boardGroup.add(gyro1, gyro2);

      const coreMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
      const coreRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.52, 32), coreMat);
      coreRing.rotation.x = -Math.PI / 2; coreRing.position.set(0, 0.37, 0);
      boardGroup.add(coreRing);

      // IC Pins
      const pinMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.18 });
      for (let i = -3; i <= 3; i++) {
        [-0.88, 0.88].forEach(z => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.18), pinMat);
          p.position.set(i * 0.22, 0.13, z); boardGroup.add(p);
        });
        [-0.88, 0.88].forEach(x => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), pinMat);
          p.position.set(x, 0.13, i * 0.22); boardGroup.add(p);
        });
      }

      // Mounted Capacitors, Resistors, Transistors, Status LEDs
      const capMat = new THREE.MeshStandardMaterial({ color: 0x1677ff, metalness: 0.68, roughness: 0.22 });
      const capTopMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 });
      [[-2.4, -1.5], [-2.4, -0.8], [-1.7, -1.5], [2.2, 1.4], [2.2, 0.7], [-2.6, 1.6]].forEach(([x, z]) => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.48, 20), capMat);
        c.position.set(x, 0.34, z); c.castShadow = true;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 20), capTopMat);
        top.position.set(x, 0.59, z);
        boardGroup.add(c, top);
      });

      const resMat = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.4, roughness: 0.4 });
      [[-1.8, 1.5], [-1.0, 1.5], [1.6, -1.5], [2.4, -1.5], [0.2, 1.8]].forEach(([x, z]) => {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.58, 14), resMat);
        r.rotation.z = Math.PI / 2; r.position.set(x, 0.19, z); r.castShadow = true;
        boardGroup.add(r);
      });

      const ledMats = [];
      [[-3.2, -2.2, 0x00e5ff], [-2.9, -2.2, 0x10b981], [3.1, 2.2, 0x8b5cf6], [2.8, 2.2, 0x1677ff]].forEach(([x, z, col]) => {
        const lm = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.0 });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), lm);
        led.position.set(x, 0.16, z);
        boardGroup.add(led);
        ledMats.push(lm);
      });

      // High-density 3D PCB signal tracks + multiple photon packets per track
      const trackPaths = [
        [[-3.3, 0.12, -1.9], [-1.3, 0.12, -1.9], [-0.85, 0.12, -0.85]],
        [[0.85, 0.12, 0.0], [2.5, 0.12, 0.0], [3.3, 0.12, 1.2]],
        [[0.0, 0.12, 0.85], [0.0, 0.12, 2.1], [2.7, 0.12, 2.1]],
        [[-3.3, 0.12, 0.4], [-1.7, 0.12, 0.4], [-0.85, 0.12, 0.0]],
        [[0.85, 0.12, -0.5], [2.3, 0.12, -0.5], [3.2, 0.12, -1.9]],
        [[-3.3, 0.12, -0.7], [-2.1, 0.12, -0.7], [-0.85, 0.12, -0.35]],
        [[0.4, 0.12, -0.85], [0.4, 0.12, -2.1], [-2.4, 0.12, -2.1]],
      ];
      const signalDots = [];
      trackPaths.forEach((pts, idx) => {
        const vecs = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const col = idx % 3 === 0 ? 0x00e5ff : (idx % 3 === 1 ? 0x8b5cf6 : 0x1677ff);
        const curve = new THREE.CatmullRomCurve3(vecs, false, "catmullrom", 0.05);
        boardGroup.add(new THREE.Mesh(
          new THREE.TubeGeometry(curve, 28, 0.024, 6, false),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.82 })
        ));
        for (let k = 0; k < 3; k++) {
          const dot = new THREE.Group();
          dot.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })));
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: idx % 3 === 1 ? glowTexViolet : glowTexCyan,
            blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false,
          }));
          halo.scale.set(0.45, 0.45, 1);
          dot.add(halo);
          boardGroup.add(dot);
          signalDots.push({ dot, vecs, t: (idx * 0.15 + k * 0.33) % 1, speed: 0.42 + idx * 0.05 });
        }
      });

      // Floating 3D Electronic Components orbiting in depth
      const floaters = [];
      const addFloater = (mesh, x, y, z, phase) => {
        mesh.position.set(x, y, z); mesh.castShadow = true; scene.add(mesh);
        floaters.push({ mesh, x0: x, y0: y, phase, rx: 0.008 + Math.random() * 0.006, ry: 0.012 + Math.random() * 0.008 });
      };
      const fIc = new THREE.Group();
      fIc.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.85), icMat));
      fIc.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.88, 0.18, 0.88)), new THREE.LineBasicMaterial({ color: 0x00e5ff })));
      addFloater(fIc, -3.5, 1.4, 1.9, 0.2);
      addFloater(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 20), capMat), -1.7, 2.0, 2.5, 1.4);
      const fRes = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.74, 16), resMat);
      fRes.rotation.z = Math.PI / 3;
      addFloater(fRes, 4.1, 2.1, 1.6, 2.6);
      const fTr = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.26), new THREE.MeshStandardMaterial({ color: 0x00e5ff, metalness: 0.55, roughness: 0.22 }));
      addFloater(fTr, 0.5, 2.25, 2.7, 3.8);
      const fInd = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 12, 24), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 }));
      addFloater(fInd, 4.6, 0.8, -1.2, 5.0);

      // Dual-color Particle Nebula (Cyan + Purple)
      const makeCloud = (count, col, size) => {
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          pos[i * 3] = (Math.random() - 0.5) * 16;
          pos[i * 3 + 1] = (Math.random() - 0.35) * 7;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 10;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, transparent: true, opacity: 0.72 }));
        scene.add(pts);
        return pts;
      };
      const cloudCyan = makeCloud(110, 0x00e5ff, 0.06);
      const cloudViolet = makeCloud(85, 0x8b5cf6, 0.075);

      const onResize = () => {
        if (disposed) return;
        const nw = container.clientWidth || 960, nh = container.clientHeight || 460;
        camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
      };
      window.addEventListener("resize", onResize);

      let tClock = 0;
      const tick = () => {
        if (disposed) return;
        if (document.hidden) { rafId = requestAnimationFrame(tick); return; }
        const rm = reducedMotion();
        tClock += rm ? 0 : 0.018;
        mouse.cx += (mouse.tx - mouse.cx) * 0.07;
        mouse.cy += (mouse.ty - mouse.cy) * 0.07;
        mouse.sy += (mouse.sty - mouse.sy) * 0.08;

        const pScroll = rm ? 0 : mouse.sy;
        boardGroup.position.y = -0.35 - pScroll * 1.15;
        camera.position.y = 4.4 + pScroll * 1.25;
        camera.position.z = 8.6 + pScroll * 0.85;
        holoGrid.position.y = -2.2 - pScroll * 0.6;
        boardGroup.rotation.y = -0.45 + (rm ? 0 : tClock * 0.16) + mouse.cx * 0.35;
        boardGroup.rotation.x = 0.28 + Math.sin(tClock * 0.4) * 0.06 + mouse.cy * 0.22 + pScroll * 0.18;
        heroScanMat.uniforms.uTime.value = tClock;
        coreCrystal.rotation.y = tClock * 1.15; coreCrystal.rotation.x = tClock * 0.65;
        coreCrystal.position.y = 0.82 + Math.sin(tClock * 2.2) * 0.08;
        coreCage.rotation.y = -tClock * 0.8; coreCage.position.y = coreCrystal.position.y;
        coreHalo.position.y = coreCrystal.position.y;
        coreRing.rotation.z = tClock * 1.4;
        gyro1.rotation.x = Math.PI / 2 + Math.sin(tClock * 0.9) * 0.45;
        gyro1.rotation.y = tClock * 0.85;
        gyro2.rotation.x = Math.PI / 2 - Math.cos(tClock * 0.7) * 0.5;
        gyro2.rotation.z = -tClock * 0.65;

        ledMats.forEach((lm, idx) => { lm.emissiveIntensity = 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(tClock * 3.5 + idx * 1.4)); });
        purpleLight.intensity = 4.5 + Math.sin(tClock * 2.0) * 1.4;
        blueLight.intensity = 4.2 + Math.cos(tClock * 2.3) * 1.3;

        signalDots.forEach(s => {
          s.t = (s.t + (rm ? 0 : s.speed * 0.016)) % 1;
          const total = s.vecs.length - 1, segF = s.t * total, idx = Math.min(total - 1, Math.floor(segF));
          s.dot.position.lerpVectors(s.vecs[idx], s.vecs[idx + 1], segF - idx);
        });
        floaters.forEach(f => {
          if (!rm) {
            f.mesh.position.y = f.y0 + Math.sin(tClock * 1.6 + f.phase) * 0.24;
            f.mesh.position.x = f.x0 + Math.cos(tClock * 0.9 + f.phase) * 0.14;
            f.mesh.rotation.x += f.rx; f.mesh.rotation.y += f.ry;
          }
        });
        cloudCyan.rotation.y = tClock * 0.05 + mouse.cx * 0.12;
        cloudViolet.rotation.y = -tClock * 0.04 + mouse.cx * 0.08;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(tick);
      };
      tick();

      return () => {
        disposed = true; cancelAnimationFrame(rafId);
        window.removeEventListener("mousemove", onMove); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize);
        renderer.dispose();
      };
    }
    return () => { disposed = true; window.removeEventListener("mousemove", onMove); window.removeEventListener("scroll", onScroll); };
  }

  // ==================== 2. HIGH-ANIMATION INTERACTIVE 3D PCB ENVIRONMENT ====================
  function makePcbSilkscreenTexture(THREE, title, vddText) {
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 768;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#071124";
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = "rgba(0, 229, 255, 0.10)";
    ctx.lineWidth = 1;
    for (let x = 0; x < c.width; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
    for (let y = 0; y < c.height; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }

    ctx.strokeStyle = "rgba(0, 229, 255, 0.55)";
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

    ctx.fillStyle = "#F1F5F9";
    ctx.font = "bold 22px monospace";
    ctx.fillText("CIRCUITMIND AI · INTERACTIVE 3D PCB", 42, 56);
    ctx.fillStyle = "#00E5FF";
    ctx.font = "bold 18px monospace";
    ctx.fillText(title.slice(0, 48), 42, 84);

    ctx.fillStyle = "#EF4444"; ctx.fillText(`+VDD (${vddText})`, 44, 195);
    ctx.fillStyle = "#94A3B8"; ctx.fillText("GND (0 V)", 44, 595);
    ctx.fillStyle = "#00E5FF"; ctx.fillText("VIN (IN+ / IN-)", 44, 395);
    ctx.fillStyle = "#10B981"; ctx.fillText("VOUT (SIGNAL)", c.width - 210, 395);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function build3DPart(THREE, kind, id, label) {
    const g = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.22 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 });

    if (kind === "nmos" || kind === "pmos") {
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.66), metalMat);
      tab.position.set(0, 0.14, -0.18); tab.castShadow = true;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.28, 0.52),
        new THREE.MeshStandardMaterial({ color: kind === "pmos" ? 0x1e1b4b : 0x0f172a, metalness: 0.38, roughness: 0.36 })
      );
      body.position.set(0, 0.26, 0.04); body.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.03, 0.09),
        new THREE.MeshStandardMaterial({ color: kind === "pmos" ? 0x8b5cf6 : 0x00e5ff, emissive: kind === "pmos" ? 0x6d28d9 : 0x0284c7, emissiveIntensity: 0.9 })
      );
      stripe.position.set(0, 0.41, 0.12);
      g.add(tab, body, stripe);
      [-0.2, 0, 0.2].forEach(px => {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.34), metalMat);
        pin.position.set(px, 0.12, 0.36); g.add(pin);
      });
    } else if (kind === "npn" || kind === "pnp") {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.46, 16, 1, false, 0, Math.PI * 1.4),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.32, roughness: 0.35 })
      );
      body.position.y = 0.46; body.castShadow = true; g.add(body);
      [-0.12, 0, 0.12].forEach(px => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), metalMat);
        leg.position.set(px, 0.14, 0); g.add(leg);
      });
    } else if (kind === "resistor") {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.72, 18),
        new THREE.MeshStandardMaterial({ color: 0xd6b88d, metalness: 0.15, roughness: 0.5 })
      );
      body.rotation.z = Math.PI / 2; body.position.y = 0.26; body.castShadow = true; g.add(body);
      [[-0.2, 0x8b5cf6], [-0.07, 0x00e5ff], [0.07, 0x1677ff], [0.22, 0xf59e0b]].forEach(([bx, col]) => {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.055, 18), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 }));
        band.rotation.z = Math.PI / 2; band.position.set(bx, 0.26, 0); g.add(band);
      });
      [-0.46, 0.46].forEach(lx => {
        const lh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), metalMat);
        lh.rotation.z = Math.PI / 2; lh.position.set(lx * 0.85, 0.26, 0);
        const lv = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), metalMat);
        lv.position.set(lx, 0.13, 0); g.add(lh, lv);
      });
    } else if (kind === "capacitor") {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.74, 24), new THREE.MeshStandardMaterial({ color: 0x1677ff, metalness: 0.65, roughness: 0.24 }));
      cap.position.y = 0.43; cap.castShadow = true;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 24), metalMat);
      top.position.y = 0.81;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.05), new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.6 }));
      stripe.position.set(0, 0.43, 0.25);
      g.add(cap, top, stripe);
    } else if (kind === "inductor") {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 12, 24), copperMat);
      coil.rotation.x = Math.PI / 2; coil.position.y = 0.26; coil.castShadow = true; g.add(coil);
    } else if (kind === "opamp" || kind === "ic") {
      const pkg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.88), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.25 }));
      pkg.position.y = 0.21; pkg.castShadow = true;
      const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 24), new THREE.MeshBasicMaterial({ color: 0x8b5cf6, side: THREE.DoubleSide }));
      glowRing.rotation.x = -Math.PI / 2; glowRing.position.y = 0.36; g.add(pkg, glowRing);
      for (let i = -1.5; i <= 1.5; i += 1) {
        [-0.5, 0.5].forEach(pz => {
          const pin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.16), metalMat);
          pin.position.set(i * 0.26, 0.12, pz); g.add(pin);
        });
      }
    } else if (kind === "power" || kind === "vsource") {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.50, 0.56), new THREE.MeshStandardMaterial({ color: kind === "power" ? 0xdc2626 : 0x059669, metalness: 0.35, roughness: 0.35 }));
      blk.position.y = 0.31; blk.castShadow = true;
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), copperMat);
      screw.position.y = 0.58; g.add(blk, screw);
    } else {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.44), copperMat);
      base.position.y = 0.19;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.48, 16), metalMat);
      barrel.rotation.z = Math.PI / 2; barrel.position.set(0.26, 0.23, 0);
      g.add(base, barrel);
    }

    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 28),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.0 })
    );
    padRing.rotation.x = -Math.PI / 2; padRing.position.y = 0.06; padRing.name = "selectionHalo";
    g.add(padRing);

    const sprite = makeSpriteLabel(THREE, id, kind === "pmos" || kind === "opamp" ? "#8B5CF6" : "#00E5FF");
    sprite.position.set(0, 1.08, 0);
    g.add(sprite);

    g.userData.compId = id;
    g.userData.label = label;
    return g;
  }

  function buildComponentLayout(design) {
    const list = [];
    const devs = design?.sizing?.devices || {};
    const isUniv = Boolean(design?.sizing?.universal && design?.sizing?.universal_design);

    list.push({
      id: "J_VDD", kind: "power", name: "Power Rail Connector (+VDD)", role: "Main DC Supply Terminal",
      params: [["Supply VDD", `${design?.spec?.vdd ?? 1.8} V`], ["Total Power", eng(design?.result?.metrics?.power_w ?? 1e-4, "W")], ["Polarity", "Positive Rail"]],
      x: -4.2, z: -2.0,
    });
    list.push({
      id: "J_IN", kind: "vsource", name: "Signal Input SMA (IN+ / IN-)", role: "Differential / Single-Ended Input Port",
      params: [["Input CM", `${design?.sizing?.small?.vcm?.toFixed(2) ?? "0.90"} V`], ["AC Excitation", "1 V AC Sweep"]],
      x: -4.2, z: 0.0,
    });
    list.push({
      id: "J_OUT", kind: "output", name: "Output Port SMA (VOUT)", role: "Buffered / Amplified Output Node",
      params: [["DC Gain", `${design?.result?.metrics?.dc_gain_db?.toFixed(1) ?? "72.0"} dB`], ["GBW / BW", eng(design?.result?.metrics?.gbw_hz ?? 10e6, "Hz")], ["Phase Margin", `${design?.result?.metrics?.pm_deg?.toFixed(1) ?? "67.3"}°`]],
      x: 4.2, z: 0.0,
    });

    if (isUniv) {
      const comps = design.sizing.universal_design.components || [];
      comps.forEach(c => {
        list.push({
          id: c.id, kind: c.kind, name: `${c.id} (${c.kind.toUpperCase()})`,
          role: c.role || "Circuit Component",
          params: [["Value", c.value_str], ["Role", c.role], ["Bias", c.current_str || "-"], ["Rating", c.gm_or_rating || "-"]],
          x: -2.6 + (c.col / 4) * 5.2, z: -1.9 + (c.row / 2) * 3.8,
        });
      });
    } else {
      const entries = Object.entries(devs);
      const cols = Math.max(3, Math.ceil(entries.length / 2));
      entries.forEach(([id, d], idx) => {
        const col = idx % cols, row = Math.floor(idx / cols);
        list.push({
          id, kind: d.type, name: `${id} (${d.type.toUpperCase()} MOSFET)`,
          role: d.type === "pmos" ? "Active PMOS Load / Gain Stage" : "NMOS Diff Pair / Mirror / Sink",
          params: [
            ["Width (W)", `${(d.w * 1e6).toFixed(2)} µm`], ["Length (L)", `${(d.l * 1e6).toFixed(2)} µm`],
            ["W / L", d.wl.toFixed(1)], ["Drain Current", eng(d.id, "A")],
            ["gm / ID", `${(d.gm_id || 0).toFixed(1)} V⁻¹`], ["Region", d.region || "SAT"],
          ],
          x: -2.4 + (col / Math.max(1, cols - 1)) * 4.8,
          z: row === 0 ? -1.4 : (row === 1 ? 0.5 : 2.1),
        });
      });

      const passives = design?.sizing?.passives || {};
      if (passives.Rz > 0) list.push({ id: "Rz", kind: "resistor", name: "Rz (Zero-Nulling Resistor)", role: "Eliminates RHP Miller zero", params: [["Resistance", eng(passives.Rz, "Ω")]], x: 1.4, z: 2.1 });
      if (passives.Cc > 0) list.push({ id: "Cc", kind: "capacitor", name: "Cc (Miller Compensation Cap)", role: "Pole-splitting stability cap", params: [["Capacitance", eng(passives.Cc, "F")]], x: 2.6, z: 2.1 });
      if (passives.CL > 0) list.push({ id: "CL", kind: "capacitor", name: "CL (Output Load Capacitor)", role: "Capacitive output load", params: [["Capacitance", eng(passives.CL, "F")]], x: 3.6, z: 1.5 });
    }
    return list;
  }

  function mount3DPCB(container, design, onSelectComponent) {
    if (!container) return null;
    if (typeof window.THREE === "undefined") {
      container.replaceChildren(Object.assign(document.createElement("p"), {
        style: "padding:40px;text-align:center;color:#94A3B8",
        textContent: "3D WebGL view requires Three.js.",
      }));
      return null;
    }

    const THREE = window.THREE;
    let disposed = false, rafId = 0, autoRotate = true, exploded = false;
    const w = container.clientWidth || 720, h = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;outline:none;";

    const tooltip = document.createElement("div");
    tooltip.style.cssText = "position:absolute;pointer-events:none;display:none;padding:6px 10px;border-radius:8px;background:rgba(8,13,27,0.94);border:1px solid #00E5FF;color:#F1F5F9;font:600 11.5px 'JetBrains Mono',monospace;z-index:5;box-shadow:0 0 18px rgba(0,229,255,0.34);";
    container.replaceChildren(renderer.domElement, tooltip);

    scene.add(new THREE.AmbientLight(0x1e293b, 1.8));
    const dirCyan = new THREE.DirectionalLight(0x00e5ff, 2.4);
    dirCyan.position.set(6, 11, 6); dirCyan.castShadow = true; dirCyan.shadow.mapSize.set(1024, 1024);
    scene.add(dirCyan);
    const ptBlue = new THREE.PointLight(0x1677ff, 5.4, 24);
    ptBlue.position.set(-5.5, 4.8, 3.5); scene.add(ptBlue);
    const ptViolet = new THREE.PointLight(0x8b5cf6, 4.0, 22);
    ptViolet.position.set(5.2, 4.2, -4.5); scene.add(ptViolet);

    // Holographic Ground Reference Plane
    const gridHelper = new THREE.GridHelper(22, 26, 0x00e5ff, 0x1677ff);
    gridHelper.position.y = -1.1;
    gridHelper.material.opacity = 0.22;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);

    // PCB Group (supports Exploded Layer View!)
    const boardLayer = new THREE.Group();
    scene.add(boardLayer);

    const titleStr = design?.sizing?.universal_design?.title || design?.spec?.topology || "CMOS_OPAMP";
    const vddStr = `${design?.spec?.vdd ?? 1.8}V`;
    const silkTex = makePcbSilkscreenTexture(THREE, titleStr, vddStr);
    const pcbMatTop = new THREE.MeshStandardMaterial({ map: silkTex, metalness: 0.30, roughness: 0.42 });
    const pcbMatSide = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.45, roughness: 0.45 });
    const pcb = new THREE.Mesh(
      new THREE.BoxGeometry(10.4, 0.24, 7.3),
      [pcbMatSide, pcbMatSide, pcbMatTop, pcbMatSide, pcbMatSide, pcbMatSide]
    );
    pcb.position.y = -0.09; pcb.receiveShadow = true;
    boardLayer.add(pcb);

    // Glowing PCB edge rim + 4 Brass Standoffs + GLSL Laser Scan Wave
    boardLayer.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(10.44, 0.26, 7.34)),
      new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.72 })
    ));
    const pcbScanMat = makeScanShaderMaterial(THREE, 0x00e5ff);
    const pcbScanPlane = new THREE.Mesh(new THREE.PlaneGeometry(10.3, 7.2), pcbScanMat);
    pcbScanPlane.rotation.x = -Math.PI / 2;
    pcbScanPlane.position.y = 0.04;
    boardLayer.add(pcbScanPlane);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.22 });
    [[-4.8, -3.25], [4.8, -3.25], [-4.8, 3.25], [4.8, 3.25]].forEach(([sx, sz]) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.4, 16), brassMat);
      stand.position.set(sx, -0.12, sz); boardLayer.add(stand);
    });

    // Traces Layer (separates upward during Explode View)
    const traceLayer = new THREE.Group();
    scene.add(traceLayer);
    const flowActors = [];
    const addTrace = (pts, colorHex, speed = 0.42) => {
      const vecs = pts.map(([x, z]) => new THREE.Vector3(x, 0.06, z));
      const curve = new THREE.CatmullRomCurve3(vecs, false, "catmullrom", 0.05);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.032, 8, false),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88 })
      );
      traceLayer.add(tube);
      for (let k = 0; k < 3; k++) {
        const pulse = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 10), new THREE.MeshBasicMaterial({ color: colorHex }));
        traceLayer.add(pulse);
        flowActors.push({ mesh: pulse, curve, t: k * 0.33, speed });
      }
    };

    // Layout Components + Automatic Drop-In Cascade + Trace Connections
    const layout = buildComponentLayout(design);
    const compLayer = new THREE.Group();
    scene.add(compLayer);
    const compGroups = [];
    let selectedId = layout[3]?.id || layout[0]?.id;

    const rmInit = reducedMotion();
    layout.forEach((item, idx) => {
      const grp = build3DPart(THREE, item.kind, item.id, item.name);
      grp.position.set(item.x, rmInit ? 0.03 : 3.2 + idx * 0.25, item.z);
      grp.userData.info = item;
      grp.userData.targetY = 0.03;
      grp.userData.dropDelay = idx * 0.04;
      compLayer.add(grp);
      compGroups.push(grp);
      if (item.id !== "J_VDD" && item.id !== "J_IN" && item.id !== "J_OUT") {
        addTrace([[item.x, item.z], [item.x, 0.0]], item.kind === "pmos" ? 0x8b5cf6 : 0x00e5ff, 0.35);
      }
    });

    // Main Power, Signal, and Feedback Highways
    addTrace([[-4.2, -2.0], [-1.5, -2.0], [1.5, -2.0], [3.5, -2.0]], 0x1677ff, 0.35);
    addTrace([[-4.2, 0.0], [-2.2, 0.0], [0.0, 0.0], [2.2, 0.0], [4.2, 0.0]], 0x00e5ff, 0.52);
    addTrace([[1.4, 2.1], [2.6, 2.1], [3.6, 1.5], [4.2, 0.0]], 0x8b5cf6, 0.42);

    // Expanding Power-Up / Signal Rings + Additive Glow Halos + 3D Output Waveform Ribbon
    const portRings = [];
    const glowTexPcbC = makeGlowTexture(THREE, "0,229,255");
    const glowTexPcbB = makeGlowTexture(THREE, "22,119,255");
    [[-4.2, -2.0, 0x1677ff, glowTexPcbB], [-4.2, 0.0, 0x00e5ff, glowTexPcbC], [4.2, 0.0, 0x10b981, glowTexPcbC]].forEach(([px, pz, col, gTex], idx) => {
      const pr = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.40, 28),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      pr.rotation.x = -Math.PI / 2;
      pr.position.set(px, 0.08, pz);
      traceLayer.add(pr);
      portRings.push({ mesh: pr, phase: idx * 2.1 });
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.65, depthWrite: false }));
      glow.scale.set(1.3, 1.3, 1); glow.position.set(px, 0.35, pz);
      traceLayer.add(glow);
    });

    // Live 3D Holographic Signal Wave above Output Port (J_OUT)
    const wavePtsCount = 28, wavePts = new Float32Array(wavePtsCount * 3);
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute("position", new THREE.BufferAttribute(wavePts, 3));
    const waveLine = new THREE.Line(waveGeo, new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.92 }));
    traceLayer.add(waveLine);

    // 3D Dual Counter-Rotating Reticle + Translucent Probe Beam around Selected Component
    const reticle = new THREE.Group();
    const retRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.024, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.92 })
    );
    retRing.rotation.x = Math.PI / 2;
    const retOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.015, 8, 24, Math.PI * 1.4),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.85 })
    );
    retOuter.rotation.x = Math.PI / 2;
    const probeBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.42, 2.2, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    probeBeam.position.y = 1.1;
    reticle.add(retRing, retOuter, probeBeam);
    compLayer.add(reticle);

    // Vertical Interconnect Pillars revealed in Explode 3D Mode
    const explodeMat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.0 });
    const explodeGroup = new THREE.Group();
    scene.add(explodeGroup);
    layout.forEach(item => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(item.x, -0.9, item.z), new THREE.Vector3(item.x, 1.35, item.z)]);
      explodeGroup.add(new THREE.Line(g, explodeMat));
    });

    // Ambient 3D Particles
    const pCount = 80, pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 16;
      pPos[i * 3 + 1] = Math.random() * 5.5 - 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pCloud = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x00e5ff, size: 0.055, transparent: true, opacity: 0.55 }));
    scene.add(pCloud);

    // Camera Orbit + Pan + Zoom
    const camState = {
      theta: 0.45, phi: 0.86, radius: 13.5,
      targetTheta: 0.45, targetPhi: 0.86, targetRadius: 11.2,
      panX: 0, panZ: 0, targetPanX: 0, targetPanZ: 0,
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let dragMode = null, lx = 0, ly = 0, downPos = { x: 0, y: 0 }, hoveredGroup = null;

    const getTopGroup = obj => {
      let cur = obj;
      while (cur && !cur.userData?.info) cur = cur.parent;
      return cur;
    };

    const setHighlight = (grp, isHover, isSel) => {
      if (!grp) return;
      grp.traverse(ch => {
        if (ch.name === "selectionHalo") {
          ch.material.opacity = isSel ? 0.95 : (isHover ? 0.55 : 0.0);
        } else if (ch.isMesh && ch.material && ch.material.emissive && ch.type !== "Sprite") {
          if (isHover || isSel) {
            if (ch.userData.origEmissive === undefined) ch.userData.origEmissive = ch.material.emissive.getHex();
            ch.material.emissive.setHex(isSel ? 0x00e5ff : 0x1677ff);
            ch.material.emissiveIntensity = isSel ? 0.55 : 0.36;
          } else if (ch.userData.origEmissive !== undefined) {
            ch.material.emissive.setHex(ch.userData.origEmissive);
            ch.material.emissiveIntensity = 0.0;
          }
        }
      });
      const targetS = isHover ? 1.12 : (isSel ? 1.07 : 1.0);
      grp.scale.set(targetS, targetS, targetS);
    };

    const focusOn = info => {
      if (!info) return;
      reticle.position.set(info.x, 0.14, info.z);
    };

    const dom = renderer.domElement;
    dom.oncontextmenu = e => e.preventDefault();
    dom.onmousedown = e => {
      autoRotate = false;
      dragMode = (e.button === 2 || e.shiftKey) ? "pan" : "orbit";
      lx = e.clientX; ly = e.clientY;
      downPos = { x: e.clientX, y: e.clientY };
    };
    dom.onmousemove = e => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (dragMode === "orbit") {
        camState.targetTheta -= (e.clientX - lx) * 0.008;
        camState.targetPhi = Math.max(0.20, Math.min(1.42, camState.targetPhi - (e.clientY - ly) * 0.007));
        lx = e.clientX; ly = e.clientY;
      } else if (dragMode === "pan") {
        camState.targetPanX = Math.max(-5, Math.min(5, camState.targetPanX - (e.clientX - lx) * 0.015));
        camState.targetPanZ = Math.max(-4, Math.min(4, camState.targetPanZ - (e.clientY - ly) * 0.015));
        lx = e.clientX; ly = e.clientY;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(compGroups, true);
      const hitGrp = hits.length ? getTopGroup(hits[0].object) : null;
      if (hitGrp !== hoveredGroup) {
        if (hoveredGroup) setHighlight(hoveredGroup, false, hoveredGroup.userData.compId === selectedId);
        hoveredGroup = hitGrp;
        if (hoveredGroup) setHighlight(hoveredGroup, true, hoveredGroup.userData.compId === selectedId);
      }
      if (hoveredGroup) {
        dom.style.cursor = "pointer";
        tooltip.style.display = "block";
        tooltip.style.left = `${e.clientX - rect.left + 14}px`;
        tooltip.style.top = `${e.clientY - rect.top - 10}px`;
        tooltip.textContent = hoveredGroup.userData.info.name;
      } else {
        dom.style.cursor = dragMode ? "grabbing" : "grab";
        tooltip.style.display = "none";
      }
    };
    window.addEventListener("mouseup", e => {
      if (dragMode && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5 && hoveredGroup) {
        selectedId = hoveredGroup.userData.compId;
        compGroups.forEach(g => setHighlight(g, g === hoveredGroup, g.userData.compId === selectedId));
        focusOn(hoveredGroup.userData.info);
        if (onSelectComponent) onSelectComponent(hoveredGroup.userData.info);
      }
      dragMode = null;
    });
    dom.onwheel = e => {
      e.preventDefault();
      camState.targetRadius = Math.max(4.5, Math.min(20.0, camState.targetRadius + e.deltaY * 0.008));
    };

    const initialInfo = layout.find(i => i.id === selectedId) || layout[0];
    if (initialInfo) {
      const initGrp = compGroups.find(g => g.userData.compId === initialInfo.id);
      if (initGrp) setHighlight(initGrp, false, true);
      focusOn(initialInfo);
      if (onSelectComponent) onSelectComponent(initialInfo);
    }

    const onResize = () => {
      if (disposed) return;
      const nw = container.clientWidth || 720, nh = container.clientHeight || 480;
      camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", onResize);

    let clock = 0;
    const tick = () => {
      if (disposed) return;
      if (document.hidden) { rafId = requestAnimationFrame(tick); return; }
      const rm = reducedMotion();
      clock += rm ? 0 : 0.018;
      if (autoRotate && !rm) camState.targetTheta += 0.0055;

      // Smooth Explode View Layer Separation
      const boardTargetY = exploded ? -0.9 : 0.0;
      const traceTargetY = exploded ? 0.55 : 0.0;
      const compTargetY = exploded ? 1.35 : 0.0;
      boardLayer.position.y += (boardTargetY - boardLayer.position.y) * 0.1;
      traceLayer.position.y += (traceTargetY - traceLayer.position.y) * 0.1;
      compLayer.position.y += (compTargetY - compLayer.position.y) * 0.1;

      // Component drop-in spring animation
      compGroups.forEach(grp => {
        if (clock > grp.userData.dropDelay || rm) {
          grp.position.y += (grp.userData.targetY - grp.position.y) * 0.14;
        }
      });

      // Holographic scan, Exploded interconnects, Reticle & Live 3D Waveform Ribbon
      pcbScanMat.uniforms.uTime.value = clock;
      const targetExplodeAlpha = exploded ? 0.38 : 0.0;
      explodeMat.opacity += (targetExplodeAlpha - explodeMat.opacity) * 0.1;

      reticle.rotation.y = clock * 1.8;
      retOuter.rotation.z = -clock * 2.6;
      const rScale = 1.0 + 0.08 * Math.sin(clock * 4.0);
      reticle.scale.set(rScale, 1, rScale);

      const wArr = waveGeo.attributes.position.array;
      for (let i = 0; i < wavePtsCount; i++) {
        const u = i / (wavePtsCount - 1);
        wArr[i * 3] = 3.1 + u * 2.1;
        wArr[i * 3 + 1] = 1.15 + Math.sin(u * Math.PI * 3.5 - clock * 5.0) * 0.24 * Math.sin(u * Math.PI);
        wArr[i * 3 + 2] = 0.0;
      }
      waveGeo.attributes.position.needsUpdate = true;

      portRings.forEach(pr => {
        const s = 0.8 + ((clock * 0.9 + pr.phase) % 1.4);
        pr.mesh.scale.set(s, s, s);
        pr.mesh.material.opacity = Math.max(0, 1.0 - (s - 0.8) / 1.4);
      });

      camState.theta += (camState.targetTheta - camState.theta) * 0.09;
      camState.phi += (camState.targetPhi - camState.phi) * 0.09;
      camState.radius += (camState.targetRadius - camState.radius) * 0.09;
      camState.panX += (camState.targetPanX - camState.panX) * 0.09;
      camState.panZ += (camState.targetPanZ - camState.panZ) * 0.09;

      const sinP = Math.sin(camState.phi), cosP = Math.cos(camState.phi);
      camera.position.set(
        camState.panX + camState.radius * sinP * Math.sin(camState.theta),
        camState.radius * cosP,
        camState.panZ + camState.radius * sinP * Math.cos(camState.theta)
      );
      camera.lookAt(camState.panX, 0.2, camState.panZ);

      flowActors.forEach(a => {
        a.t = (a.t + (rm ? 0 : a.speed * 0.015)) % 1;
        const pos = a.curve.getPointAt(a.t);
        const tan = a.curve.getTangentAt(a.t);
        a.mesh.position.copy(pos);
        a.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.normalize());
      });
      pCloud.rotation.y = clock * 0.04;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return {
      setPreset: mode => {
        autoRotate = false;
        if (mode === "top") { camState.targetPhi = 0.16; camState.targetTheta = 0.0; camState.targetRadius = 11.5; }
        else if (mode === "front") { camState.targetPhi = 1.22; camState.targetTheta = 0.0; camState.targetRadius = 10.5; }
        else { camState.targetPhi = 0.86; camState.targetTheta = 0.45; camState.targetRadius = 11.2; }
        camState.targetPanX = 0; camState.targetPanZ = 0;
      },
      selectById: id => {
        const info = layout.find(i => i.id === id);
        if (!info) return;
        selectedId = id;
        compGroups.forEach(g => setHighlight(g, false, g.userData.compId === selectedId));
        focusOn(info);
      },
      toggleRotate: () => { autoRotate = !autoRotate; return autoRotate; },
      toggleExplode: () => { exploded = !exploded; return exploded; },
      zoomIn: () => { camState.targetRadius = Math.max(4.5, camState.targetRadius - 1.5); },
      zoomOut: () => { camState.targetRadius = Math.min(20.0, camState.targetRadius + 1.5); },
      dispose: () => { disposed = true; cancelAnimationFrame(rafId); window.removeEventListener("resize", onResize); renderer.dispose(); },
    };
  }

  // ==================== 3. REALISTIC CAD 3D MODELISTIC ENVIRONMENT ====================
  function makeModelPcbTexture(THREE, title, vddText) {
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 768;
    const ctx = c.getContext("2d");
    // Rich dark emerald/teal FR-4 solder mask finish
    const bgGrad = ctx.createLinearGradient(0, 0, 1024, 768);
    bgGrad.addColorStop(0, "#082722");
    bgGrad.addColorStop(0.5, "#0B322B");
    bgGrad.addColorStop(1, "#061D1A");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle fiberglass weave texture
    ctx.strokeStyle = "rgba(255,255,255,0.03)";
    ctx.lineWidth = 1;
    for (let x = 0; x < c.width; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
    for (let y = 0; y < c.height; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }

    // Gold ENIG perimeter & copper traces under soldermask
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

    ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
    ctx.lineWidth = 4;
    [[90, 190, 930, 190], [90, 384, 930, 384], [90, 580, 930, 580]].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    });

    // White CAD silkscreen nomenclature
    ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
    ctx.font = "bold 20px monospace";
    ctx.fillText(`CIRCUITMIND CAD MODEL · ${title.slice(0, 38)}`, 42, 54);
    ctx.font = "bold 16px monospace";
    ctx.fillStyle = "rgba(253, 224, 71, 0.92)";
    ctx.fillText(`REV 4.2 · FR4-TG170 · VDD=${vddText}`, 42, 80);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText("J_VDD (+)", 44, 178);
    ctx.fillText("J_IN (SMA)", 44, 370);
    ctx.fillText("J_OUT (SMA)", c.width - 170, 370);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function buildRealisticPart(THREE, kind, id, label) {
    const g = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.92, roughness: 0.18 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 });
    const epoxyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.12, roughness: 0.42 });

    const addSolderPad = (px, pz, w = 0.14, d = 0.18) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), goldMat);
      pad.position.set(px, 0.015, pz);
      g.add(pad);
    };

    if (kind === "nmos" || kind === "pmos") {
      // TO-252 DPAK MOSFET with drain copper tab, laser-marked molded package & bent gull-wing pins
      const drainTab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.68), metalMat);
      drainTab.position.set(0, 0.06, -0.16); drainTab.castShadow = true;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), epoxyMat);
      hole.position.set(0, 0.06, -0.34);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.28, 0.50), epoxyMat);
      body.position.set(0, 0.22, 0.04); body.castShadow = true;
      const accentBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.02, 0.08),
        new THREE.MeshStandardMaterial({ color: kind === "pmos" ? 0xa78bfa : 0x38bdf8, metalness: 0.3, roughness: 0.35 })
      );
      accentBar.position.set(0, 0.365, -0.10);
      addSolderPad(0, -0.16, 0.82, 0.72);
      g.add(drainTab, hole, body, accentBar);
      [-0.22, 0, 0.22].forEach(px => {
        const legH = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.22), metalMat);
        legH.position.set(px, 0.14, 0.34);
        const legV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), metalMat);
        legV.position.set(px, 0.08, 0.43);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.12), metalMat);
        foot.position.set(px, 0.03, 0.46);
        addSolderPad(px, 0.46, 0.14, 0.18);
        g.add(legH, legV, foot);
      });
    } else if (kind === "npn" || kind === "pnp") {
      // TO-92 Classic D-Case BJT with fanned leads
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 18, 1, false, 0, Math.PI * 1.45), epoxyMat);
      cyl.position.y = 0.50; cyl.castShadow = true;
      const flatFace = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.06), epoxyMat);
      flatFace.position.set(0, 0.50, 0.12); flatFace.castShadow = true;
      g.add(cyl, flatFace);
      [-0.14, 0, 0.14].forEach(px => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 8), metalMat);
        leg.position.set(px, 0.16, 0);
        addSolderPad(px, 0, 0.1, 0.1);
        g.add(leg);
      });
    } else if (kind === "resistor") {
      // Ceramic dogbone axial resistor with metallic end-caps, color bands & bent U-leads
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.56, 20),
        new THREE.MeshStandardMaterial({ color: 0xe7c697, metalness: 0.1, roughness: 0.52 })
      );
      core.rotation.z = Math.PI / 2; core.position.y = 0.28; core.castShadow = true; g.add(core);
      [-0.31, 0.31].forEach(ex => {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0xd6b07c, metalness: 0.15, roughness: 0.45 }));
        cap.rotation.z = Math.PI / 2; cap.position.set(ex, 0.28, 0); cap.castShadow = true; g.add(cap);
      });
      [[-0.18, 0xb91c1c], [-0.06, 0x7c3aed], [0.06, 0x0284c7], [0.18, 0xf59e0b]].forEach(([bx, col]) => {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.126, 0.05, 20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }));
        band.rotation.z = Math.PI / 2; band.position.set(bx, 0.28, 0); g.add(band);
      });
      [-0.48, 0.48].forEach(lx => {
        const lh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), metalMat);
        lh.rotation.z = Math.PI / 2; lh.position.set(lx * 0.85, 0.28, 0);
        const lv = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), metalMat);
        lv.position.set(lx, 0.14, 0);
        addSolderPad(lx, 0, 0.14, 0.14);
        g.add(lh, lv);
      });
    } else if (kind === "capacitor") {
      // Radial Aluminum Electrolytic Can with K-vent top scoring & negative stripe
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.72, 28),
        new THREE.MeshStandardMaterial({ color: 0x0f3b8c, metalness: 0.48, roughness: 0.28 })
      );
      sleeve.position.y = 0.40; sleeve.castShadow = true;
      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 28), metalMat);
      topCap.position.y = 0.77;
      const negStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.66, 0.04), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }));
      negStripe.position.set(0, 0.40, 0.27);
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 24), epoxyMat);
      baseRing.position.y = 0.05;
      addSolderPad(-0.1, 0, 0.12, 0.12); addSolderPad(0.1, 0, 0.12, 0.12);
      g.add(sleeve, topCap, negStripe, baseRing);
    } else if (kind === "inductor") {
      // Ferrite Toroid with 10 Enameled Copper Wire Turns
      const core = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 14, 28), epoxyMat);
      core.rotation.x = Math.PI / 2; core.position.y = 0.24; core.castShadow = true; g.add(core);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const turn = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), copperMat);
        turn.position.set(Math.cos(ang) * 0.26, 0.24, Math.sin(ang) * 0.26);
        turn.rotation.y = -ang;
        g.add(turn);
      }
      addSolderPad(-0.26, 0, 0.16, 0.16); addSolderPad(0.26, 0, 0.16, 0.16);
    } else if (kind === "opamp" || kind === "ic") {
      // Realistic SOIC / DIP Integrated Circuit with Pin-1 notch & gull-wing leads
      const pkg = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.26, 0.84), epoxyMat);
      pkg.position.y = 0.20; pkg.castShadow = true;
      const notch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.27, 16), new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5 }));
      notch.position.set(-0.62, 0.205, 0);
      const pin1Dot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), goldMat);
      pin1Dot.position.set(-0.46, 0.335, 0.28);
      g.add(pkg, notch, pin1Dot);
      for (let i = -1.5; i <= 1.5; i += 1) {
        [-0.50, 0.50].forEach(pz => {
          const pinTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.18), metalMat);
          pinTop.position.set(i * 0.28, 0.16, pz * 0.92);
          const pinFoot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.08), metalMat);
          pinFoot.position.set(i * 0.28, 0.08, pz * 1.04);
          addSolderPad(i * 0.28, pz * 1.05, 0.14, 0.18);
          g.add(pinTop, pinFoot);
        });
      }
    } else if (kind === "power") {
      // Screw Terminal Block (+VDD)
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.58), new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.15, roughness: 0.35 }));
      housing.position.y = 0.28; housing.castShadow = true;
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.10, 16), goldMat);
      screw.position.y = 0.58;
      g.add(housing, screw);
    } else {
      // Machined Gold SMA Coaxial RF Connector (J_IN / J_OUT)
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), goldMat);
      base.position.y = 0.22; base.castShadow = true;
      const dirSign = id === "J_IN" ? -1 : 1;
      const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.14, 6), goldMat);
      hexNut.rotation.z = Math.PI / 2; hexNut.position.set(dirSign * 0.28, 0.22, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.38, 20), goldMat);
      barrel.rotation.z = Math.PI / 2; barrel.position.set(dirSign * 0.48, 0.22, 0); barrel.castShadow = true;
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), metalMat);
      pin.rotation.z = Math.PI / 2; pin.position.set(dirSign * 0.52, 0.22, 0);
      g.add(base, hexNut, barrel, pin);
    }

    const sprite = makeSpriteLabel(THREE, id, kind === "pmos" || kind === "opamp" ? "#A78BFA" : "#38BDF8");
    sprite.position.set(0, 1.15, 0);
    g.add(sprite);

    g.userData.compId = id;
    g.userData.label = label;
    return g;
  }

  function mount3DModel(container, design, onSelectComponent) {
    if (!container) return null;
    if (typeof window.THREE === "undefined") {
      container.replaceChildren(Object.assign(document.createElement("p"), {
        style: "padding:40px;text-align:center;color:#94A3B8",
        textContent: "3D Model View requires Three.js.",
      }));
      return null;
    }

    const THREE = window.THREE;
    let disposed = false, rafId = 0, autoRotate = true, exploded = false, xray = false;
    const w = container.clientWidth || 720, h = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;outline:none;";

    const tooltip = document.createElement("div");
    tooltip.style.cssText = "position:absolute;pointer-events:none;display:none;padding:6px 10px;border-radius:8px;background:rgba(15,23,42,0.95);border:1px solid #38BDF8;color:#F8FAFC;font:600 11.5px 'JetBrains Mono',monospace;z-index:5;box-shadow:0 10px 24px rgba(0,0,0,0.45);";
    container.replaceChildren(renderer.domElement, tooltip);

    // CAD Studio 3-Point PBR Lighting + Shadow Receiver Floor
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.15));
    const keySpot = new THREE.DirectionalLight(0xfffbeb, 2.3);
    keySpot.position.set(7, 13, 8); keySpot.castShadow = true; keySpot.shadow.mapSize.set(1024, 1024);
    scene.add(keySpot);
    const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimCyan.position.set(-8, 5, -7); scene.add(rimCyan);
    const fillViolet = new THREE.PointLight(0x8b5cf6, 2.2, 22);
    fillViolet.position.set(6, 4, -6); scene.add(fillViolet);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.25; floor.receiveShadow = true;
    scene.add(floor);
    const studioGrid = new THREE.GridHelper(22, 22, 0x334155, 0x1e293b);
    studioGrid.position.y = -1.24; studioGrid.material.opacity = 0.45; studioGrid.material.transparent = true;
    scene.add(studioGrid);

    // Board Assembly Layer
    const boardLayer = new THREE.Group();
    scene.add(boardLayer);

    const titleStr = design?.sizing?.universal_design?.title || design?.spec?.topology || "CMOS_OPAMP";
    const vddStr = `${design?.spec?.vdd ?? 1.8}V`;
    const fr4Top = new THREE.MeshStandardMaterial({ map: makeModelPcbTexture(THREE, titleStr, vddStr), metalness: 0.22, roughness: 0.48 });
    const fr4Edge = new THREE.MeshStandardMaterial({ color: 0xb4975a, metalness: 0.65, roughness: 0.32 });
    const pcbMesh = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.26, 7.3), [fr4Edge, fr4Edge, fr4Top, fr4Edge, fr4Edge, fr4Edge]);
    pcbMesh.position.y = -0.13; pcbMesh.receiveShadow = true; pcbMesh.castShadow = true;
    boardLayer.add(pcbMesh);

    // Corner M3 Brass Hex Standoffs + Steel Socket Screws + Brushed Aluminum Heatsink Rails
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.18 });
    [[-4.85, -3.3], [4.85, -3.3], [-4.85, 3.3], [4.85, 3.3]].forEach(([sx, sz]) => {
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.95, 6), brassMat);
      hex.position.set(sx, -0.72, sz); hex.castShadow = true;
      const screwHead = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 16), steelMat);
      screwHead.position.set(sx, 0.05, sz); screwHead.castShadow = true;
      boardLayer.add(hex, screwHead);
    });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.26 });
    [-3.15, 3.15].forEach(rz => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 0.24), railMat);
      rail.position.set(0, 0.06, rz); rail.castShadow = true;
      boardLayer.add(rail);
    });

    // Copper Trace Bus Layer
    const traceLayer = new THREE.Group();
    scene.add(traceLayer);
    const copperBusMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 });
    [[[-4.2, -2.0], [3.5, -2.0]], [[-4.2, 0.0], [4.2, 0.0]], [[1.4, 2.1], [3.6, 1.5], [4.2, 0.0]]].forEach(pts => {
      const vecs = pts.map(([x, z]) => new THREE.Vector3(x, 0.015, z));
      const curve = new THREE.CatmullRomCurve3(vecs, false, "catmullrom", 0.04);
      traceLayer.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.028, 6, false), copperBusMat));
    });

    // Mounted Realistic 3D CAD Components
    const layout = buildComponentLayout(design);
    const compLayer = new THREE.Group();
    scene.add(compLayer);
    const compGroups = [];
    const epoxyMeshes = [];
    let selectedId = layout[3]?.id || layout[0]?.id;

    const rmInit = reducedMotion();
    layout.forEach((item, idx) => {
      const grp = buildRealisticPart(THREE, item.kind, item.id, item.name);
      grp.position.set(item.x, rmInit ? 0.0 : 2.6 + idx * 0.2, item.z);
      grp.userData.info = item;
      grp.userData.targetY = 0.0;
      grp.userData.dropDelay = idx * 0.035;
      grp.traverse(ch => { if (ch.isMesh && ch.material?.color?.getHex() === 0x18181b) epoxyMeshes.push(ch.material); });
      compLayer.add(grp);
      compGroups.push(grp);
    });

    // CAD Bounding Box Selection Highlight
    const selBox = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 1)), 0x38bdf8);
    compLayer.add(selBox);

    const camState = {
      theta: 0.55, phi: 0.88, radius: 11.4,
      targetTheta: 0.55, targetPhi: 0.88, targetRadius: 10.6,
      panX: 0, panZ: 0, targetPanX: 0, targetPanZ: 0,
    };

    const focusOn = (info, zoomInOnSelect = false) => {
      if (!info) return;
      const grp = compGroups.find(g => g.userData.compId === info.id);
      if (grp) selBox.setFromObject(grp);
      if (zoomInOnSelect) {
        camState.targetPanX = info.x * 0.65;
        camState.targetPanZ = info.z * 0.65;
        camState.targetRadius = 6.8;
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let dragMode = null, lx = 0, ly = 0, downPos = { x: 0, y: 0 }, hoveredGroup = null;
    const getTopGroup = obj => {
      let cur = obj;
      while (cur && !cur.userData?.info) cur = cur.parent;
      return cur;
    };

    const dom = renderer.domElement;
    dom.oncontextmenu = e => e.preventDefault();
    dom.onmousedown = e => {
      autoRotate = false;
      dragMode = (e.button === 2 || e.shiftKey) ? "pan" : "orbit";
      lx = e.clientX; ly = e.clientY;
      downPos = { x: e.clientX, y: e.clientY };
    };
    dom.onmousemove = e => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (dragMode === "orbit") {
        camState.targetTheta -= (e.clientX - lx) * 0.008;
        camState.targetPhi = Math.max(0.20, Math.min(1.42, camState.targetPhi - (e.clientY - ly) * 0.007));
        lx = e.clientX; ly = e.clientY;
      } else if (dragMode === "pan") {
        camState.targetPanX = Math.max(-5, Math.min(5, camState.targetPanX - (e.clientX - lx) * 0.015));
        camState.targetPanZ = Math.max(-4, Math.min(4, camState.targetPanZ - (e.clientY - ly) * 0.015));
        lx = e.clientX; ly = e.clientY;
      }
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(compGroups, true);
      const hitGrp = hits.length ? getTopGroup(hits[0].object) : null;
      if (hitGrp !== hoveredGroup) {
        if (hoveredGroup) hoveredGroup.scale.set(1, 1, 1);
        hoveredGroup = hitGrp;
        if (hoveredGroup) hoveredGroup.scale.set(1.09, 1.09, 1.09);
      }
      if (hoveredGroup) {
        dom.style.cursor = "pointer";
        tooltip.style.display = "block";
        tooltip.style.left = `${e.clientX - rect.left + 14}px`;
        tooltip.style.top = `${e.clientY - rect.top - 10}px`;
        tooltip.textContent = hoveredGroup.userData.info.name;
      } else {
        dom.style.cursor = dragMode ? "grabbing" : "grab";
        tooltip.style.display = "none";
      }
    };
    window.addEventListener("mouseup", e => {
      if (dragMode && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5 && hoveredGroup) {
        selectedId = hoveredGroup.userData.compId;
        focusOn(hoveredGroup.userData.info, true);
        if (onSelectComponent) onSelectComponent(hoveredGroup.userData.info);
      }
      dragMode = null;
    });
    dom.onwheel = e => {
      e.preventDefault();
      camState.targetRadius = Math.max(4.0, Math.min(19.0, camState.targetRadius + e.deltaY * 0.008));
    };

    const initialInfo = layout.find(i => i.id === selectedId) || layout[0];
    if (initialInfo) {
      focusOn(initialInfo, false);
      if (onSelectComponent) onSelectComponent(initialInfo);
    }

    const onResize = () => {
      if (disposed) return;
      const nw = container.clientWidth || 720, nh = container.clientHeight || 480;
      camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", onResize);

    let clock = 0;
    const tick = () => {
      if (disposed) return;
      if (document.hidden) { rafId = requestAnimationFrame(tick); return; }
      const rm = reducedMotion();
      clock += rm ? 0 : 0.018;
      if (autoRotate && !rm) camState.targetTheta += 0.0045;

      boardLayer.position.y += ((exploded ? -0.8 : 0.0) - boardLayer.position.y) * 0.1;
      traceLayer.position.y += ((exploded ? 0.5 : 0.0) - traceLayer.position.y) * 0.1;
      compLayer.position.y += ((exploded ? 1.25 : 0.0) - compLayer.position.y) * 0.1;

      compGroups.forEach(grp => {
        if (clock > grp.userData.dropDelay || rm) {
          grp.position.y += (grp.userData.targetY - grp.position.y) * 0.15;
        }
      });
      const selGrp = compGroups.find(g => g.userData.compId === selectedId);
      if (selGrp) selBox.setFromObject(selGrp);

      camState.theta += (camState.targetTheta - camState.theta) * 0.09;
      camState.phi += (camState.targetPhi - camState.phi) * 0.09;
      camState.radius += (camState.targetRadius - camState.radius) * 0.09;
      camState.panX += (camState.targetPanX - camState.panX) * 0.09;
      camState.panZ += (camState.targetPanZ - camState.panZ) * 0.09;

      const sinP = Math.sin(camState.phi), cosP = Math.cos(camState.phi);
      camera.position.set(
        camState.panX + camState.radius * sinP * Math.sin(camState.theta),
        camState.radius * cosP,
        camState.panZ + camState.radius * sinP * Math.cos(camState.theta)
      );
      camera.lookAt(camState.panX, 0.25, camState.panZ);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return {
      setPreset: mode => {
        autoRotate = false;
        if (mode === "top") { camState.targetPhi = 0.16; camState.targetTheta = 0.0; camState.targetRadius = 11.2; }
        else if (mode === "front") { camState.targetPhi = 1.22; camState.targetTheta = 0.0; camState.targetRadius = 9.8; }
        else { camState.targetPhi = 0.88; camState.targetTheta = 0.55; camState.targetRadius = 10.6; }
        camState.targetPanX = 0; camState.targetPanZ = 0;
      },
      selectById: id => {
        const info = layout.find(i => i.id === id);
        if (!info) return;
        selectedId = id;
        focusOn(info, true);
      },
      toggleXray: () => {
        xray = !xray;
        fr4Top.transparent = xray; fr4Top.opacity = xray ? 0.32 : 1.0; fr4Top.needsUpdate = true;
        epoxyMeshes.forEach(m => { m.wireframe = xray; });
        return xray;
      },
      toggleRotate: () => { autoRotate = !autoRotate; return autoRotate; },
      toggleExplode: () => { exploded = !exploded; return exploded; },
      zoomIn: () => { camState.targetRadius = Math.max(4.0, camState.targetRadius - 1.5); },
      zoomOut: () => { camState.targetRadius = Math.min(19.0, camState.targetRadius + 1.5); },
      dispose: () => { disposed = true; cancelAnimationFrame(rafId); window.removeEventListener("resize", onResize); renderer.dispose(); },
    };
  }

  // ==================== 4. TRUE MULTI-LEVEL 3D VOLUMETRIC CIRCUIT VIEW ====================
  function build3DCircuitGraph(design) {
    const nodes = [];
    const wireSpecs = [];
    const devs = design?.sizing?.devices || {};
    const isUniv = Boolean(design?.sizing?.universal && design?.sizing?.universal_design);

    const pushNode = (id, kind, name, role, params, x, y, z, valLabel, layerType = "sig") => {
      nodes.push({ id, kind, name, role, params, x, y, z, valLabel, layerType });
    };

    pushNode("J_VDD", "power", `+VDD Supply Rail (${design?.spec?.vdd ?? 1.8} V)`, "Overhead DC Supply Rail",
      [["Supply", `${design?.spec?.vdd ?? 1.8} V`], ["Total Power", eng(design?.result?.metrics?.power_w ?? 1e-4, "W")]],
      -4.6, 2.0, -1.6, `+VDD ${design?.spec?.vdd ?? 1.8}V`, "vdd");
    pushNode("J_IN", "vsource", "Signal Input (VIN)", "Primary Circuit Input Node",
      [["Input CM", `${design?.sizing?.small?.vcm?.toFixed(2) ?? "0.90"} V`], ["Excitation", "1 V AC"]],
      -4.6, 0.05, 0.0, "VIN (IN+)", "sig");
    pushNode("J_OUT", "output", "Output Port (VOUT)", "Circuit Output Load Node",
      [["DC Gain", `${design?.result?.metrics?.dc_gain_db?.toFixed(1) ?? "72.0"} dB`], ["GBW / BW", eng(design?.result?.metrics?.gbw_hz ?? 10e6, "Hz")]],
      4.7, 0.05, 0.0, "VOUT", "sig");

    if (isUniv) {
      const comps = design.sizing.universal_design.components || [];
      const cellSeen = {};
      comps.forEach(c => {
        const key = `${c.col}_${c.row}`;
        cellSeen[key] = (cellSeen[key] || 0) + 1;
        const zOff = (cellSeen[key] - 1) * 1.15 * (cellSeen[key] % 2 === 0 ? 1 : -1);
        const x = -3.4 + (c.col / 4) * 6.8;
        const y = c.row === 0 ? 1.05 : (c.row === 2 ? -0.78 : 0.05);
        const layerType = c.row === 0 ? "fb" : (c.row === 2 ? "gnd" : "sig");
        pushNode(c.id, c.kind, `${c.id} (${c.value_str})`, c.role || "Component",
          [["Value", c.value_str], ["Nets", `${c.net_a} ↔ ${c.net_b}`], ["Bias", c.current_str || "-"], ["Rating", c.gm_or_rating || "-"]],
          x, y, zOff, `${c.id} · ${c.value_str}`, layerType);
      });

      // Build exact netlist wires from universal schematic net_a / net_b / net_ctrl
      const netMap = {};
      const linkNet = (net, id) => {
        const n = (net || "").trim().toLowerCase();
        if (!n) return;
        (netMap[n] = netMap[n] || []).push(id);
      };
      linkNet("in", "J_IN"); linkNet("inp", "J_IN"); linkNet("vin", "J_IN");
      linkNet("out", "J_OUT"); linkNet("vout", "J_OUT");
      comps.forEach(c => { linkNet(c.net_a, c.id); linkNet(c.net_b, c.id); linkNet(c.net_ctrl, c.id); });

      Object.entries(netMap).forEach(([net, ids]) => {
        const uniq = [...new Set(ids)];
        if (net === "vdd" || net === "vcc") {
          uniq.forEach(id => wireSpecs.push({ from: id, to: "RAIL_VDD", net, kind: "vdd" }));
        } else if (net === "0" || net === "gnd") {
          uniq.forEach(id => wireSpecs.push({ from: id, to: "RAIL_GND", net, kind: "gnd" }));
        } else {
          for (let i = 0; i < uniq.length - 1; i++) {
            wireSpecs.push({ from: uniq[i], to: uniq[i + 1], net, kind: net.includes("out") || net.includes("in") ? "sig" : "fb" });
          }
        }
      });
    } else {
      // Exact topological 3D coordinates for CMOS ICs
      const CMOS_POS = {
        two_stage_opamp: {
          M8: [-3.4, -0.55, -1.65], M5: [-2.1, -0.65, 0.0],
          M1: [-1.4, 0.08, -1.35], M2: [-1.4, 0.08, 1.35],
          M3: [0.3, 0.72, -1.35], M4: [0.3, 0.72, 1.35],
          Rz: [1.5, 1.28, 1.05], Cc: [2.7, 1.28, 1.05],
          M6: [2.5, 0.72, -0.95], M7: [2.5, -0.65, -0.95],
          CL: [3.9, -0.45, 0.0],
        },
        folded_cascode_ota: {
          M12: [-3.6, -0.6, -1.6], M3: [-2.6, -0.65, 0.0],
          M1: [-1.6, 0.05, -1.3], M2: [-1.6, 0.05, 1.3],
          M4: [0.0, 0.95, -1.4], M5: [0.0, 0.95, 1.4],
          M6: [1.5, 0.35, -1.2], M7: [1.5, 0.35, 1.2],
          M8: [2.7, -0.25, -1.2], M9: [2.7, -0.25, 1.2],
          M10: [3.6, -0.75, -1.2], M11: [3.6, -0.75, 1.2],
          CL: [4.2, -0.45, 0.0],
        },
        common_source_amp: {
          M3: [-2.2, 0.72, -1.4], M2: [0.2, 0.72, 0.0], M1: [0.2, -0.55, 0.0], CL: [3.1, -0.45, 0.0],
        },
        current_mirror: {
          M3: [-1.6, 0.55, -1.1], M1: [-1.6, -0.55, -1.1], M4: [1.6, 0.55, 1.1], M2: [1.6, -0.55, 1.1],
        },
      };
      const posMap = CMOS_POS[design?.spec?.topology] || CMOS_POS.two_stage_opamp;

      Object.entries(devs).forEach(([id, d], idx) => {
        const p = posMap[id] || [-2.5 + (idx % 4) * 1.6, 0.05, Math.floor(idx / 4) * 1.5 - 0.8];
        const valLbl = `${id} · ${(d.w * 1e6).toFixed(1)}µ/${(d.l * 1e6).toFixed(2)}µ`;
        pushNode(id, d.type, `${id} (${d.type.toUpperCase()} MOSFET)`, d.type === "pmos" ? "PMOS Stage / Load" : "NMOS Pair / Mirror",
          [["W / L", `${(d.w * 1e6).toFixed(2)} / ${(d.l * 1e6).toFixed(2)} µm`], ["Current ID", eng(d.id, "A")], ["gm / ID", `${(d.gm_id || 0).toFixed(1)} V⁻¹`], ["Region", d.region || "SAT"]],
          p[0], p[1], p[2], valLbl, p[1] > 0.8 ? "fb" : (p[1] < -0.2 ? "gnd" : "sig"));
      });
      const passives = design?.sizing?.passives || {};
      if (passives.Rz > 0) {
        const p = posMap.Rz || [1.5, 1.28, 1.05];
        pushNode("Rz", "resistor", "Rz (Zero-Nulling Resistor)", "RHP Zero Canceller", [["Value", eng(passives.Rz, "Ω")]], p[0], p[1], p[2], `Rz · ${eng(passives.Rz, "Ω")}`, "fb");
      }
      if (passives.Cc > 0) {
        const p = posMap.Cc || [2.7, 1.28, 1.05];
        pushNode("Cc", "capacitor", "Cc (Miller Compensation)", "Pole-Splitting Cap", [["Value", eng(passives.Cc, "F")]], p[0], p[1], p[2], `Cc · ${eng(passives.Cc, "F")}`, "fb");
      }
      if (passives.CL > 0) {
        const p = posMap.CL || [3.9, -0.45, 0.0];
        pushNode("CL", "capacitor", "CL (Output Load Cap)", "Output Load", [["Value", eng(passives.CL, "F")]], p[0], p[1], p[2], `CL · ${eng(passives.CL, "F")}`, "gnd");
      }

      // Parse SPICE netlist to build exact multi-node 3D wiring
      const nodeIds = new Set(nodes.map(n => n.id));
      const netMap = { inp: ["J_IN"], out: ["J_OUT"] };
      (design?.netlist || "").split("\n").forEach(line => {
        const tok = line.trim().split(/\s+/);
        if (!tok.length || tok[0].startsWith("*") || tok[0].startsWith(".")) return;
        const devId = tok[0];
        if (!nodeIds.has(devId)) return;
        const terms = devId.startsWith("M") ? tok.slice(1, 4) : tok.slice(1, 3);
        terms.forEach(t => {
          const n = t.toLowerCase();
          (netMap[n] = netMap[n] || []).push(devId);
        });
      });

      Object.entries(netMap).forEach(([net, ids]) => {
        const uniq = [...new Set(ids)];
        if (net === "vdd") {
          uniq.forEach(id => wireSpecs.push({ from: id, to: "RAIL_VDD", net, kind: "vdd" }));
        } else if (net === "0") {
          uniq.forEach(id => wireSpecs.push({ from: id, to: "RAIL_GND", net, kind: "gnd" }));
        } else {
          for (let i = 0; i < uniq.length - 1; i++) {
            const wKind = (net === "nz" || net === "n2" || net === "n1") ? "fb" : (net === "nb" || net === "ntail" ? "bias" : "sig");
            wireSpecs.push({ from: uniq[i], to: uniq[i + 1], net, kind: wKind });
          }
        }
      });
    }
    return { nodes, wireSpecs };
  }

  function mount3DCircuit(container, design, onSelectComponent) {
    if (!container) return null;
    if (typeof window.THREE === "undefined") {
      container.replaceChildren(Object.assign(document.createElement("p"), {
        style: "padding:40px;text-align:center;color:#94A3B8",
        textContent: "Whole 3D Circuit View requires Three.js.",
      }));
      return null;
    }

    const THREE = window.THREE;
    let disposed = false, rafId = 0, autoRotate = true, exploded = false;
    const w = container.clientWidth || 720, h = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 130);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.26;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;outline:none;";

    const tooltip = document.createElement("div");
    tooltip.style.cssText = "position:absolute;pointer-events:none;display:none;padding:6px 10px;border-radius:8px;background:rgba(8,13,27,0.95);border:1px solid #00E5FF;color:#F8FAFC;font:600 11.5px 'JetBrains Mono',monospace;z-index:5;box-shadow:0 0 18px rgba(0,229,255,0.34);";
    container.replaceChildren(renderer.domElement, tooltip);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.35));
    const keyDir = new THREE.DirectionalLight(0xffffff, 2.1);
    keyDir.position.set(7, 12, 8); keyDir.castShadow = true;
    scene.add(keyDir);
    const cyanFill = new THREE.PointLight(0x00e5ff, 3.6, 26);
    cyanFill.position.set(-6, 4, 4); scene.add(cyanFill);
    const violetFill = new THREE.PointLight(0x8b5cf6, 3.2, 26);
    violetFill.position.set(6, 5, -5); scene.add(violetFill);

    // 3D Multi-Level Architectural Rails (+VDD Ceiling Bus, Mid Signal Grid, GND Floor Lattice)
    const vddLayer = new THREE.Group();
    const midLayer = new THREE.Group();
    const gndLayer = new THREE.Group();
    scene.add(vddLayer, midLayer, gndLayer);

    const vddRailCurve = new THREE.LineCurve3(new THREE.Vector3(-4.8, 2.0, -1.6), new THREE.Vector3(4.5, 2.0, -1.6));
    vddLayer.add(new THREE.Mesh(
      new THREE.TubeGeometry(vddRailCurve, 12, 0.055, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.25 })
    ));
    const vddCross = new THREE.LineCurve3(new THREE.Vector3(-4.8, 2.0, 1.6), new THREE.Vector3(4.5, 2.0, 1.6));
    vddLayer.add(new THREE.Mesh(
      new THREE.TubeGeometry(vddCross, 12, 0.04, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.28 })
    ));

    const midGrid = new THREE.GridHelper(12, 16, 0x00e5ff, 0x1677ff);
    midGrid.position.y = -0.02; midGrid.material.opacity = 0.14; midGrid.material.transparent = true;
    midLayer.add(midGrid);

    const gndGrid = new THREE.GridHelper(14, 14, 0x64748b, 0x1e293b);
    gndGrid.position.y = -1.6; gndGrid.material.opacity = 0.32; gndGrid.material.transparent = true;
    gndLayer.add(gndGrid);
    const gndRail = new THREE.LineCurve3(new THREE.Vector3(-4.6, -1.58, 0.0), new THREE.Vector3(4.6, -1.58, 0.0));
    gndLayer.add(new THREE.Mesh(
      new THREE.TubeGeometry(gndRail, 12, 0.05, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 })
    ));

    // Place Actual 3D Components + Netlist Wires
    const { nodes, wireSpecs } = build3DCircuitGraph(design);
    const nodePosById = {};
    const compGroups = [];
    const wireMeshes = [];
    const flowActors = [];
    let selectedId = nodes[3]?.id || nodes[0]?.id;

    const rmInit = reducedMotion();
    nodes.forEach((item, idx) => {
      nodePosById[item.id] = new THREE.Vector3(item.x, item.y, item.z);
      const grp = buildRealisticPart(THREE, item.kind, item.id, item.name);
      // Replace short label with "ID · Value" label for true circuit readability
      const oldSpr = grp.children.find(c => c.type === "Sprite");
      if (oldSpr) grp.remove(oldSpr);
      const valSpr = makeSpriteLabel(THREE, item.valLabel || item.id, item.kind === "pmos" || item.kind === "opamp" ? "#A78BFA" : "#00E5FF");
      valSpr.scale.set(1.55, 0.36, 1);
      valSpr.position.set(0, 1.05, 0);
      grp.add(valSpr);

      // Subtle translucent pedestal disc under each floating component
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.54, 0.03, 24),
        new THREE.MeshBasicMaterial({ color: item.kind === "pmos" ? 0x8b5cf6 : 0x00e5ff, transparent: true, opacity: 0.22 })
      );
      disc.position.y = -0.02;
      grp.add(disc);

      grp.position.set(item.x, rmInit ? item.y : item.y + 1.8 + idx * 0.14, item.z);
      grp.userData.info = item;
      grp.userData.targetY = item.y;
      grp.userData.dropDelay = idx * 0.03;
      midLayer.add(grp);
      compGroups.push(grp);
    });

    // Render True 3D Volumetric Netlist Wires + Solder Junction Spheres + Electron Pulses
    const glowCyanTex = makeGlowTexture(THREE, "0,229,255");
    const wireGroup = new THREE.Group();
    midLayer.add(wireGroup);

    const WIRE_COL = { sig: 0x00e5ff, fb: 0x8b5cf6, bias: 0x3b82f6, vdd: 0xef4444, gnd: 0x94a3b8 };
    wireSpecs.forEach((ws, idx) => {
      const a = nodePosById[ws.from];
      if (!a) return;
      let pts = [];
      if (ws.to === "RAIL_VDD") {
        const railZ = a.z > 0 ? 1.6 : -1.6;
        pts = [new THREE.Vector3(a.x, a.y + 0.22, a.z), new THREE.Vector3(a.x, 2.0, a.z), new THREE.Vector3(a.x, 2.0, railZ)];
      } else if (ws.to === "RAIL_GND") {
        pts = [new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(a.x, -1.58, a.z), new THREE.Vector3(a.x, -1.58, 0.0)];
      } else {
        const b = nodePosById[ws.to];
        if (!b) return;
        const midX = (a.x + b.x) * 0.5;
        pts = [
          new THREE.Vector3(a.x, a.y + 0.16, a.z),
          new THREE.Vector3(midX, a.y + 0.16, a.z),
          new THREE.Vector3(midX, b.y + 0.16, b.z),
          new THREE.Vector3(b.x, b.y + 0.16, b.z),
        ];
      }

      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.06);
      const col = WIRE_COL[ws.kind] || 0x00e5ff;
      const mat = new THREE.MeshStandardMaterial({
        color: col, emissive: col, emissiveIntensity: ws.kind === "gnd" ? 0.12 : 0.45, metalness: 0.55, roughness: 0.25,
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, ws.kind === "gnd" ? 0.022 : 0.032, 7, false), mat);
      tube.userData = { from: ws.from, to: ws.to, baseCol: col, baseEmissive: ws.kind === "gnd" ? 0.12 : 0.45 };
      wireGroup.add(tube);
      wireMeshes.push(tube);

      // Node Junction Sphere at bends
      const jSphere = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), mat);
      jSphere.position.copy(pts[1]);
      wireGroup.add(jSphere);

      if (ws.kind !== "gnd") {
        const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCyanTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.75, depthWrite: false }));
        halo.scale.set(0.36, 0.36, 1);
        pulse.add(halo);
        wireGroup.add(pulse);
        flowActors.push({ mesh: pulse, curve, t: (idx * 0.19) % 1, speed: 0.45 });
      }
    });

    const selBox = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 1)), 0x00e5ff);
    midLayer.add(selBox);

    const camState = {
      theta: 0.52, phi: 0.92, radius: 12.8,
      targetTheta: 0.52, targetPhi: 0.92, targetRadius: 11.8,
      panX: 0, panY: 0.2, panZ: 0, targetPanX: 0, targetPanY: 0.2, targetPanZ: 0,
    };

    const highlightNets = id => {
      const grp = compGroups.find(g => g.userData.compId === id);
      if (grp) selBox.setFromObject(grp);
      wireMeshes.forEach(wMesh => {
        const connected = wMesh.userData.from === id || wMesh.userData.to === id;
        wMesh.material.emissiveIntensity = connected ? 1.4 : wMesh.userData.baseEmissive;
        wMesh.scale.setScalar(1);
      });
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let dragMode = null, lx = 0, ly = 0, downPos = { x: 0, y: 0 }, hoveredGroup = null;
    const getTopGroup = obj => {
      let cur = obj;
      while (cur && !cur.userData?.info) cur = cur.parent;
      return cur;
    };

    const dom = renderer.domElement;
    dom.oncontextmenu = e => e.preventDefault();
    dom.onmousedown = e => {
      autoRotate = false;
      dragMode = (e.button === 2 || e.shiftKey) ? "pan" : "orbit";
      lx = e.clientX; ly = e.clientY;
      downPos = { x: e.clientX, y: e.clientY };
    };
    dom.onmousemove = e => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (dragMode === "orbit") {
        camState.targetTheta -= (e.clientX - lx) * 0.008;
        camState.targetPhi = Math.max(0.20, Math.min(1.48, camState.targetPhi - (e.clientY - ly) * 0.007));
        lx = e.clientX; ly = e.clientY;
      } else if (dragMode === "pan") {
        camState.targetPanX = Math.max(-5, Math.min(5, camState.targetPanX - (e.clientX - lx) * 0.015));
        camState.targetPanZ = Math.max(-4, Math.min(4, camState.targetPanZ - (e.clientY - ly) * 0.015));
        lx = e.clientX; ly = e.clientY;
      }
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(compGroups, true);
      const hitGrp = hits.length ? getTopGroup(hits[0].object) : null;
      if (hitGrp !== hoveredGroup) {
        if (hoveredGroup) hoveredGroup.scale.set(1, 1, 1);
        hoveredGroup = hitGrp;
        if (hoveredGroup) hoveredGroup.scale.set(1.10, 1.10, 1.10);
      }
      if (hoveredGroup) {
        dom.style.cursor = "pointer";
        tooltip.style.display = "block";
        tooltip.style.left = `${e.clientX - rect.left + 14}px`;
        tooltip.style.top = `${e.clientY - rect.top - 10}px`;
        tooltip.textContent = hoveredGroup.userData.info.name;
      } else {
        dom.style.cursor = dragMode ? "grabbing" : "grab";
        tooltip.style.display = "none";
      }
    };
    window.addEventListener("mouseup", e => {
      if (dragMode && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 5 && hoveredGroup) {
        selectedId = hoveredGroup.userData.compId;
        highlightNets(selectedId);
        const inf = hoveredGroup.userData.info;
        camState.targetPanX = inf.x * 0.55; camState.targetPanY = inf.y * 0.6; camState.targetPanZ = inf.z * 0.55;
        if (onSelectComponent) onSelectComponent(inf);
      }
      dragMode = null;
    });
    dom.onwheel = e => {
      e.preventDefault();
      camState.targetRadius = Math.max(4.2, Math.min(20.0, camState.targetRadius + e.deltaY * 0.008));
    };

    const initialInfo = nodes.find(i => i.id === selectedId) || nodes[0];
    if (initialInfo) {
      highlightNets(initialInfo.id);
      if (onSelectComponent) onSelectComponent(initialInfo);
    }

    const onResize = () => {
      if (disposed) return;
      const nw = container.clientWidth || 720, nh = container.clientHeight || 480;
      camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", onResize);

    let clock = 0;
    const tick = () => {
      if (disposed) return;
      if (document.hidden) { rafId = requestAnimationFrame(tick); return; }
      const rm = reducedMotion();
      clock += rm ? 0 : 0.018;
      if (autoRotate && !rm) camState.targetTheta += 0.0048;

      vddLayer.position.y += ((exploded ? 0.95 : 0.0) - vddLayer.position.y) * 0.1;
      gndLayer.position.y += ((exploded ? -0.95 : 0.0) - gndLayer.position.y) * 0.1;

      compGroups.forEach(grp => {
        if (clock > grp.userData.dropDelay || rm) {
          const expOffset = exploded ? (grp.userData.info.layerType === "fb" ? 0.55 : (grp.userData.info.layerType === "gnd" ? -0.5 : 0)) : 0;
          grp.position.y += ((grp.userData.targetY + expOffset) - grp.position.y) * 0.14;
        }
      });
      const selGrp = compGroups.find(g => g.userData.compId === selectedId);
      if (selGrp) selBox.setFromObject(selGrp);

      flowActors.forEach(a => {
        a.t = (a.t + (rm ? 0 : a.speed * 0.014)) % 1;
        a.mesh.position.copy(a.curve.getPointAt(a.t));
      });

      camState.theta += (camState.targetTheta - camState.theta) * 0.09;
      camState.phi += (camState.targetPhi - camState.phi) * 0.09;
      camState.radius += (camState.targetRadius - camState.radius) * 0.09;
      camState.panX += (camState.targetPanX - camState.panX) * 0.09;
      camState.panY += (camState.targetPanY - camState.panY) * 0.09;
      camState.panZ += (camState.targetPanZ - camState.panZ) * 0.09;

      const sinP = Math.sin(camState.phi), cosP = Math.cos(camState.phi);
      camera.position.set(
        camState.panX + camState.radius * sinP * Math.sin(camState.theta),
        camState.panY + camState.radius * cosP,
        camState.panZ + camState.radius * sinP * Math.cos(camState.theta)
      );
      camera.lookAt(camState.panX, camState.panY, camState.panZ);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return {
      setPreset: mode => {
        autoRotate = false;
        if (mode === "top") { camState.targetPhi = 0.16; camState.targetTheta = 0.0; camState.targetRadius = 12.2; }
        else if (mode === "front") { camState.targetPhi = 1.35; camState.targetTheta = 0.0; camState.targetRadius = 11.2; }
        else { camState.targetPhi = 0.92; camState.targetTheta = 0.52; camState.targetRadius = 11.8; }
        camState.targetPanX = 0; camState.targetPanY = 0.2; camState.targetPanZ = 0;
      },
      selectById: id => {
        const info = nodes.find(i => i.id === id);
        if (!info) return;
        selectedId = id;
        highlightNets(id);
        camState.targetPanX = info.x * 0.55; camState.targetPanY = info.y * 0.6; camState.targetPanZ = info.z * 0.55;
      },
      toggleRotate: () => { autoRotate = !autoRotate; return autoRotate; },
      toggleExplode: () => { exploded = !exploded; return exploded; },
      zoomIn: () => { camState.targetRadius = Math.max(4.2, camState.targetRadius - 1.5); },
      zoomOut: () => { camState.targetRadius = Math.min(20.0, camState.targetRadius + 1.5); },
      dispose: () => { disposed = true; cancelAnimationFrame(rafId); window.removeEventListener("resize", onResize); renderer.dispose(); },
    };
  }

  window.CM_SCENE3D = { mount3DHero, mount3DPCB, mount3DModel, mount3DCircuit };
})();
