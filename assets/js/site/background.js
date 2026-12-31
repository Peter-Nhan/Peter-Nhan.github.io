// Animated network behind every page: drifting nodes with packets travelling along the links.
//
// HOW TO TWEAK IT
// Search this file for "TWEAK" to find every value that is safe to change. Save with the preview
// running (docker compose up -d) and the page reloads with the result.
//
//   Colours and strength ......... COLOURS
//   How many links are drawn ..... LINK_DISTANCE
//   Smoothness / CPU use ......... FRAME_MS
//   Number of nodes, drift speed . resize()
//   Faintness behind the text .... fade()
//   Number and speed of packets .. move()
//   Glow when a packet arrives ... move() and draw()
//   Line, node and packet sizes .. draw()
//
// More nodes, longer links and a higher frame rate all use more CPU, so check on a phone too.
// The colour gradient behind the network is separate: see "Site background" in assets/css/custom.css.
// Visitors who have "reduce motion" turned on see a still picture.
(() => {
  // TWEAK colours: "red, green, blue", each 0-255. The hub is the larger node.
  // TWEAK strength: how bold the links and nodes are, from 0 (invisible) to 1 (solid).
  const COLOURS = {
    light: { link: "37, 99, 235", hub: "8, 145, 178", packet: "234, 88, 12", strength: 0.62 },
    dark: { link: "96, 165, 250", hub: "34, 211, 238", packet: "251, 146, 60", strength: 0.5 },
  };

  // TWEAK links: nodes closer than this many pixels are joined. Higher draws more links.
  const LINK_DISTANCE = 200;

  // TWEAK smoothness: the 30 is frames per second. 60 is smoother, 20 uses less CPU.
  // This doesn't change how fast things move.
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
      // TWEAK number of nodes: one per 19000 square pixels, so a lower number gives more nodes.
      // 80 is the most and 18 the fewest, whatever the screen size.
      const count = Math.round(Math.min(80, Math.max(18, (width * height) / 19000)));
      nodes = Array.from({ length: count }, (_, i) => ({
        x: random(0, width),
        y: random(0, height),
        // TWEAK drift speed: up to 9 pixels per second each way. Try -20, 20 for faster.
        vx: random(-9, 9),
        vy: random(-9, 9),
        // TWEAK hubs: every 6th node is a hub. Lower gives more hubs.
        hub: i % 6 === 0,
      }));
      packets = [];
    }
    draw();
  }

  // Keep the network faint behind the text column and strong in the margins
  function fade(x) {
    // TWEAK phones and small tablets: strength across the whole screen, from 0 to 1.
    if (width < 1024) return 0.28;
    const fromCentre = Math.abs(x - width / 2) / (width / 2);
    // TWEAK larger screens: 0.12 is the strength behind the text. Raise it to show more there, and
    // keep the two numbers adding up to 1 (for example 0.3 + 0.7). It starts getting stronger 0.5 of
    // the way from the centre to the edge, and reaches full strength 0.3 later.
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
    // TWEAK number of packets: about one for every 6 nodes. Lower gives more packets.
    if (packets.length < nodes.length / 6) {
      const from = nodes[Math.floor(Math.random() * nodes.length)];
      const options = neighbours(from);
      if (options.length) {
        packets.push({ from, to: options[Math.floor(Math.random() * options.length)], progress: 0 });
      }
    }
    for (const p of packets) {
      // TWEAK packet speed: 90 is pixels per second.
      p.progress += (90 * seconds) / Math.max(40, Math.hypot(p.to.x - p.from.x, p.to.y - p.from.y));
    }
    // TWEAK arrival glow: how many seconds a node glows after a packet reaches it.
    const GLOW_SECONDS = 0.8;
    for (const n of nodes) if (n.glow) n.glow = Math.max(0, n.glow - seconds / GLOW_SECONDS);
    for (const p of packets) if (p.progress >= 1) p.to.glow = 1;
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
    // TWEAK line thickness, in pixels.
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
      // TWEAK node sizes (radius in pixels): 10 is the glow around a hub, 5 a hub, 3 a normal node.
      if (n.hub) dot(n.x, n.y, 10, c.hub, alpha * 0.25);
      dot(n.x, n.y, n.hub ? 5 : 3, n.hub ? c.hub : c.link, alpha);
      if (n.glow) {
        // TWEAK arrival glow size (radius in pixels): 16 is the halo, 4 or 6 the bright core.
        const g = fade(n.x) * n.glow;
        dot(n.x, n.y, 16, c.packet, g * 0.2);
        dot(n.x, n.y, n.hub ? 6 : 4, c.packet, Math.min(1, g * 1.2));
      }
    }
    for (const p of packets) {
      const x = p.from.x + (p.to.x - p.from.x) * p.progress;
      const y = p.from.y + (p.to.y - p.from.y) * p.progress;
      const alpha = fade(x) * Math.sin(Math.PI * p.progress);
      // TWEAK packet sizes (radius in pixels): 6 is the glow, 2.5 the packet.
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
