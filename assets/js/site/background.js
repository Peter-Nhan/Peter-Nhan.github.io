// Animated network behind every page: drifting nodes with packets travelling along the links.
(() => {
  const COLOURS = {
    light: { link: "37, 99, 235", hub: "8, 145, 178", packet: "234, 88, 12", strength: 0.62 },
    dark: { link: "96, 165, 250", hub: "34, 211, 238", packet: "251, 146, 60", strength: 0.5 },
  };
  const LINK_DISTANCE = 200;
  const FRAME_MS = 1000 / 30;

  const canvas = document.createElement("canvas");
  canvas.id = "network-background";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let nodes = [];
  let packets = [];
  let last = 0;

  const random = (min, max) => min + Math.random() * (max - min);

  function resize() {
    const oldWidth = width;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (width !== oldWidth) {
      const count = Math.round(Math.min(80, Math.max(18, (width * height) / 19000)));
      nodes = Array.from({ length: count }, (_, i) => ({
        x: random(0, width),
        y: random(0, height),
        vx: random(-9, 9),
        vy: random(-9, 9),
        hub: i % 6 === 0,
      }));
      packets = [];
    }
    draw();
  }

  // Keep the network faint behind the text column and strong in the margins
  function fade(x) {
    if (width < 1024) return 0.28;
    const fromCentre = Math.abs(x - width / 2) / (width / 2);
    return 0.12 + 0.88 * Math.min(1, Math.max(0, (fromCentre - 0.5) / 0.3));
  }

  function neighbours(node) {
    return nodes.filter((n) => n !== node && Math.hypot(n.x - node.x, n.y - node.y) < LINK_DISTANCE);
  }

  function move(seconds) {
    for (const n of nodes) {
      n.x += n.vx * seconds;
      n.y += n.vy * seconds;
      if (n.x < 0 || n.x > width) n.vx = Math.abs(n.vx) * (n.x < 0 ? 1 : -1);
      if (n.y < 0 || n.y > height) n.vy = Math.abs(n.vy) * (n.y < 0 ? 1 : -1);
    }
    if (packets.length < nodes.length / 6) {
      const from = nodes[Math.floor(Math.random() * nodes.length)];
      const options = neighbours(from);
      if (options.length) {
        packets.push({ from, to: options[Math.floor(Math.random() * options.length)], progress: 0 });
      }
    }
    for (const p of packets) {
      p.progress += (90 * seconds) / Math.max(40, Math.hypot(p.to.x - p.from.x, p.to.y - p.from.y));
    }
    packets = packets.filter((p) => p.progress < 1);
  }

  function dot(x, y, radius, colour, alpha) {
    ctx.fillStyle = `rgba(${colour}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    const c = document.documentElement.classList.contains("dark") ? COLOURS.dark : COLOURS.light;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance >= LINK_DISTANCE) continue;
        const alpha = c.strength * (1 - distance / LINK_DISTANCE) * fade((a.x + b.x) / 2);
        ctx.strokeStyle = `rgba(${c.link}, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    for (const n of nodes) {
      const alpha = Math.min(1, c.strength * 1.5) * fade(n.x);
      if (n.hub) dot(n.x, n.y, 10, c.hub, alpha * 0.25);
      dot(n.x, n.y, n.hub ? 5 : 3, n.hub ? c.hub : c.link, alpha);
    }
    for (const p of packets) {
      const x = p.from.x + (p.to.x - p.from.x) * p.progress;
      const y = p.from.y + (p.to.y - p.from.y) * p.progress;
      const alpha = fade(x) * Math.sin(Math.PI * p.progress);
      dot(x, y, 6, c.packet, alpha * 0.25);
      dot(x, y, 2.5, c.packet, alpha);
    }
  }

  function tick(now) {
    if (still.matches) return;
    requestAnimationFrame(tick);
    if (now - last < FRAME_MS) return;
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    move(seconds);
    draw();
  }

  window.addEventListener("resize", resize);
  still.addEventListener("change", () => requestAnimationFrame(tick));
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ["class"] });
  resize();
  requestAnimationFrame(tick);
})();
