import * as THREE from 'three';

function painted(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  paint(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function woodFloor(): THREE.Texture {
  const texture = painted(1024, 1024, (g) => {
    for (let row = 0; row < 16; row++) {
      for (let col = -1; col < 4; col++) {
        const tone = 58 + Math.sin(row * 12.9 + col * 78.2) * 5;
        g.fillStyle = `hsl(30 42% ${tone}%)`;
        g.fillRect(col * 256 + (row % 2) * 128, row * 64, 254, 62);
      }
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 4);
  return texture;
}

export function blackboard(): THREE.Texture {
  return painted(1500, 450, (g) => {
    g.fillStyle = '#2f6b53';
    g.fillRect(0, 0, 1500, 450);
    g.fillStyle = '#ffffff12';
    for (let i = 0; i < 40; i++) g.fillRect((i * 397) % 1500, (i * 131) % 450, 220, 12);
    g.fillStyle = g.strokeStyle = '#f3f1e2';
    g.font = '92px sans-serif';
    g.fillText('第三课  勾股定理', 90, 150);
    g.font = '80px sans-serif';
    g.fillText('a² + b² = c²', 140, 300);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(1080, 110);
    g.lineTo(1080, 330);
    g.lineTo(1360, 330);
    g.closePath();
    g.stroke();
  });
}

/** 学生偷画的：一幅老师的鬼脸，一只乌龟。 */
export function doodle(index: number): THREE.Texture {
  return painted(256, 256, (g) => {
    const circle = (x: number, y: number, r: number, from = 0, to = Math.PI * 2) => {
      g.beginPath();
      g.arc(x, y, r, from, to);
      g.stroke();
    };
    g.strokeStyle = index === 0 ? '#ffe27a' : '#ff9ec4';
    g.lineWidth = 9;
    g.lineCap = 'round';
    if (index === 0) {
      circle(128, 130, 88);
      circle(95, 110, 20);
      circle(161, 110, 20);
      circle(128, 150, 45, 0.2, Math.PI - 0.2);
      circle(100, 34, 22, Math.PI, 0);
      circle(156, 34, 22, Math.PI, 0);
      return;
    }
    circle(118, 160, 70, Math.PI, 0);
    circle(212, 130, 24);
    for (const x of [75, 160]) circle(x, 176, 16, 0, Math.PI);
    for (const x of [85, 118, 151]) circle(x, 135, 14);
    g.beginPath();
    g.moveTo(48, 160);
    g.lineTo(190, 160);
    g.stroke();
  });
}
