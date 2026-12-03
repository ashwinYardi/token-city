import * as THREE from 'three';

export type FaceVariant = 'hero' | 'rajan' | 'maya' | 'kabir' | 'meera';

export class CelArtPalette {
  public readonly toonGrad: THREE.DataTexture;
  public readonly outlineMat: THREE.MeshBasicMaterial;

  public readonly grassTex: THREE.CanvasTexture;
  public readonly cobbleTex: THREE.CanvasTexture;
  public readonly roofTex: THREE.CanvasTexture;
  public readonly plasterTex: THREE.CanvasTexture;
  public readonly crateTex: THREE.CanvasTexture;
  public readonly awningCoralTex: THREE.CanvasTexture;
  public readonly awningBlueTex: THREE.CanvasTexture;
  public readonly dieTex: THREE.CanvasTexture;
  public readonly woodPlankTex: THREE.CanvasTexture;
  public readonly strawberryTex: THREE.CanvasTexture;

  private faceCache = new Map<FaceVariant, THREE.CanvasTexture>();

  constructor() {
    // 4-band crisp Wind Waker cel-shading gradient
    const colors = new Uint8Array([
      84, 94, 128, 255,   // Cool navy-indigo shadow
      152, 162, 180, 255, // Mid-shadow
      224, 226, 228, 255, // Bright lit surface
      255, 255, 255, 255, // Warm highlight band
    ]);
    this.toonGrad = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
    this.toonGrad.minFilter = THREE.NearestFilter;
    this.toonGrad.magFilter = THREE.NearestFilter;
    this.toonGrad.generateMipmaps = false;
    this.toonGrad.needsUpdate = true;

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x132338,
      side: THREE.BackSide,
    });

    this.grassTex = this.makeGrassTex();
    this.cobbleTex = this.makeCobbleTex();
    this.roofTex = this.makeRoofTex();
    this.plasterTex = this.makePlasterTex();
    this.crateTex = this.makeCrateTex();
    this.awningCoralTex = this.makeStripeTex('#e2542b', '#fff5dc');
    this.awningBlueTex = this.makeStripeTex('#1274b8', '#fff5dc');
    this.dieTex = this.makeDieTex();
    this.woodPlankTex = this.makeWoodTex();
    this.strawberryTex = this.makeStrawberryTex();
  }

  public toon(
    color: string | number,
    opts?: {
      map?: THREE.Texture;
      emissive?: string | number;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      depthWrite?: boolean;
      side?: THREE.Side;
    }
  ): THREE.MeshToonMaterial {
    return new THREE.MeshToonMaterial({
      color,
      gradientMap: this.toonGrad,
      map: opts?.map,
      emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : undefined,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1,
      depthWrite: opts?.depthWrite ?? true,
      side: opts?.side ?? THREE.FrontSide,
    });
  }

  public outline<T extends THREE.Mesh>(mesh: T, scale = 1.055): T {
    const out = new THREE.Mesh(mesh.geometry, this.outlineMat);
    out.scale.setScalar(scale);
    mesh.add(out);
    return mesh;
  }

  /** Expressive Wind Waker painted face textures mapped cleanly onto front of head sphere */
  public getFaceTexture(variant: FaceVariant): THREE.CanvasTexture {
    const existing = this.faceCache.get(variant);
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Base warm skin tone per character
    const skinMap: Record<FaceVariant, string> = {
      hero: '#f6c79c',
      rajan: '#df9d6c',
      maya: '#e8ad7e',
      kabir: '#d99666',
      meera: '#eec098',
    };
    ctx.fillStyle = skinMap[variant];
    ctx.fillRect(0, 0, 512, 256);

    // Note: SphereGeometry default UV places +Z front at u = 0.25 (x = 128) or u = 0.75 depending on rotation.
    // We'll place the face centered at u = 0.5 (x = 256) and rotate head Y by -Math.PI/2 so +Z faces forward!
    const cx = 256;
    const cy = 132;

    // Subtle warm cheek blush
    ctx.fillStyle = 'rgba(235, 112, 92, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 20, 14, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 46, cy + 20, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (variant === 'kabir') {
      // Kabir wears a stylish cream silk blindfold across his eyes!
      ctx.fillStyle = '#fff5df';
      ctx.fillRect(0, cy - 30, 512, 42);
      ctx.strokeStyle = '#152538';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, cy - 30);
      ctx.lineTo(512, cy - 30);
      ctx.moveTo(0, cy + 12);
      ctx.lineTo(512, cy + 12);
      ctx.stroke();

      // Subtle embroidered compass emblem on blindfold
      ctx.strokeStyle = '#1274b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx + 8, cy - 9);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 8, cy - 9);
      ctx.closePath();
      ctx.stroke();
    } else {
      // Big expressive Wind Waker eyes!
      const eyeOffset = 30;
      const eyeY = cy - 6;

      [-1, 1].forEach((dir) => {
        const ex = cx + dir * eyeOffset;
        // White sclera
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 17, 21, dir * -0.06, 0, Math.PI * 2);
        ctx.fill();

        // Crisp upper eyelash / Wind Waker cat-eye brow liner
        ctx.strokeStyle = '#152538';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(ex, eyeY + 2, 18, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();

        // Iris color per character
        const irisColor =
          variant === 'hero'
            ? '#136843'
            : variant === 'rajan'
              ? '#5c2a12'
              : variant === 'maya'
                ? '#157548'
                : '#5c2d9c';
        ctx.fillStyle = irisColor;
        ctx.beginPath();
        ctx.ellipse(ex - dir * 1.5, eyeY + 2, 10, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        // Deep pupil
        ctx.fillStyle = '#132338';
        ctx.beginPath();
        ctx.ellipse(ex - dir * 1.5, eyeY + 2, 5.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bright anime specular catchlights
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 4, eyeY - 4, 4.2, 0, Math.PI * 2);
        ctx.arc(ex + 4, eyeY + 5, 2.0, 0, Math.PI * 2);
        ctx.fill();

        // Expressive eyebrows
        ctx.strokeStyle = variant === 'hero' ? '#9e621c' : '#1b2636';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (variant === 'rajan') {
          // Sly cocked brow
          ctx.moveTo(ex - 14, eyeY - 26 + (dir === 1 ? -4 : 2));
          ctx.quadraticCurveTo(ex, eyeY - 33, ex + 14, eyeY - 24);
        } else if (variant === 'meera') {
          // Focused determined brow
          ctx.moveTo(ex - 13, eyeY - 27 + (dir === -1 ? -2 : 4));
          ctx.lineTo(ex + 13, eyeY - 27 + (dir === 1 ? -2 : 4));
        } else {
          ctx.moveTo(ex - 13, eyeY - 26);
          ctx.quadraticCurveTo(ex, eyeY - 32, ex + 13, eyeY - 25);
        }
        ctx.stroke();
      });

      // Rajan wears dark tinted gambler shades with gold bridge
      if (variant === 'rajan') {
        ctx.fillStyle = 'rgba(18, 28, 44, 0.82)';
        ctx.strokeStyle = '#f4b829';
        ctx.lineWidth = 3.5;
        [-1, 1].forEach((dir) => {
          const ex = cx + dir * 31;
          ctx.beginPath();
          ctx.roundRect(ex - 21, eyeY - 15, 42, 26, 7);
          ctx.fill();
          ctx.stroke();
        });
        ctx.beginPath();
        ctx.moveTo(cx - 10, eyeY - 6);
        ctx.lineTo(cx + 10, eyeY - 6);
        ctx.stroke();
      }
    }

    // Stylized little nose tick
    ctx.strokeStyle = 'rgba(84, 45, 26, 0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx + 3, cy + 16);
    ctx.lineTo(cx - 2, cy + 18);
    ctx.stroke();

    // Expressive Wind Waker mouth
    ctx.strokeStyle = '#2e1a16';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (variant === 'rajan') {
      // Confident smirk
      ctx.moveTo(cx - 14, cy + 32);
      ctx.quadraticCurveTo(cx + 2, cy + 37, cx + 18, cy + 25);
    } else if (variant === 'meera') {
      // Focused slight grin
      ctx.moveTo(cx - 12, cy + 30);
      ctx.quadraticCurveTo(cx, cy + 34, cx + 13, cy + 29);
    } else if (variant === 'kabir') {
      // Calm serene smile
      ctx.moveTo(cx - 14, cy + 28);
      ctx.quadraticCurveTo(cx, cy + 40, cx + 14, cy + 28);
    } else {
      // Bright cheerful hero / Maya smile
      ctx.moveTo(cx - 15, cy + 27);
      ctx.quadraticCurveTo(cx, cy + 42, cx + 15, cy + 27);
    }
    ctx.stroke();

    // Maya gets cute freckles
    if (variant === 'maya') {
      ctx.fillStyle = 'rgba(130, 68, 36, 0.5)';
      [
        [cx - 38, cy + 14],
        [cx - 46, cy + 18],
        [cx - 34, cy + 20],
        [cx + 38, cy + 14],
        [cx + 46, cy + 18],
        [cx + 34, cy + 20],
      ].forEach(([fx, fy]) => {
        ctx.beginPath();
        ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.faceCache.set(variant, tex);
    return tex;
  }

  private makeGrassTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#5bb849';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 180; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const len = 10 + Math.random() * 18;
      ctx.strokeStyle = i % 3 === 0 ? '#79d65c' : '#43993b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 4, y - len * 0.6, x + 7, y - len);
      ctx.stroke();
    }
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#fff7c4' : i % 3 === 1 ? '#ffd24c' : '#ff8a6b';
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeCobbleTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c4ab7e';
    ctx.fillRect(0, 0, 256, 256);

    const tones = ['#f7ead0', '#edd9b2', '#e4caa0', '#faf0d9'];
    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 20;
      for (let col = -1; col < 7; col++) {
        const x = col * 42 + offset;
        const y = r * rh;
        ctx.fillStyle = tones[(r * 3 + col + 8) % tones.length];
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, 38, rh - 4, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(21, 37, 56, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeRoofTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d9532f';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 26) {
      for (let x = 0; x < 256; x += 32) {
        const ox = ((y / 26) % 2) * 16;
        ctx.fillStyle = (x + y) % 64 === 0 ? '#ed6f47' : '#c74320';
        ctx.beginPath();
        ctx.arc(x + ox, y + 13, 15, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(19, 35, 56, 0.38)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makePlasterTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fbf1da';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.4)' : 'rgba(212,185,138,0.25)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 24 + Math.random() * 36, 9 + Math.random() * 14);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeCrateTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d98a47';
    ctx.fillRect(0, 0, 256, 256);

    // Horizontal wood planks
    for (let y = 0; y < 256; y += 36) {
      ctx.fillStyle = y % 72 === 0 ? '#e39a56' : '#cc7d3d';
      ctx.fillRect(0, y, 256, 34);
      ctx.strokeStyle = '#3d2410';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, y, 256, 36);
    }
    // Outer frame + diagonal brace
    ctx.strokeStyle = '#6b3e19';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(238, 238);
    ctx.stroke();

    // Ink outline
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);

    // Subtle BPE stencil stamp
    ctx.fillStyle = '#152538';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BPE-42B', 128, 138);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeStripeTex(colA: string, colB: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const sw = 32;
    for (let x = 0; x < 256; x += sw) {
      ctx.fillStyle = (x / sw) % 2 === 0 ? colA : colB;
      ctx.fillRect(x, 0, sw, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeDieTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);

    // Classic 5-pip die pattern (coral center + navy corners)
    const pips: [number, number, string][] = [
      [68, 68, '#152538'],
      [188, 68, '#152538'],
      [128, 128, '#e2542b'],
      [68, 188, '#152538'],
      [188, 188, '#152538'],
    ];
    pips.forEach(([px, py, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 22, 0, Math.PI * 2);
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeWoodTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#9c6233';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#ab6d3b' : '#8d5529';
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = 'rgba(21,37,56,0.35)';
      ctx.fillRect(0, y + 30, 256, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeStrawberryTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d92b4c';
    ctx.fillRect(0, 0, 256, 256);

    // Golden strawberry seeds
    ctx.fillStyle = '#ffd966';
    for (let y = 24; y < 240; y += 36) {
      for (let x = 22; x < 240; x += 36) {
        const ox = ((y / 36) % 2) * 18;
        ctx.beginPath();
        ctx.ellipse(x + ox, y, 4.5, 7, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
