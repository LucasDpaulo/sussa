// Move a textura original seguindo as cristas da paisagem, em coordenadas da imagem.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D landscape;
uniform float time;
uniform vec2 crop;
out vec4 pixel;
void main() {
  vec2 p = (uv - vec2(.58,.5)) * crop + vec2(.58,.5);
  // O horizonte e a areia percorrem distâncias diferentes. As laterais
  // permanecem dentro da textura mesmo no ponto mais distante do percurso.
  float layer = smoothstep(.20, .84, p.y);
  float travel = mix(.09*sin(time*.075), .15*sin(time*.095 + .65), layer);
  p.x += sin(3.14159*p.x) * travel;
  float x = p.x;
  float farRidge = .50 - .11*sin(5.7*x-.35) - .35*x + .055*sin(11.*x);
  float nearRidge = .69 + .17*sin(4.5*x+.15) + .10*sin(8.*x+.4) - .27*x;
  float sand = smoothstep(farRidge-.13, farRidge+.04, p.y);
  float near = smoothstep(nearRidge-.09, nearRidge+.07, p.y);
  float swell = sin(8.*x-time*.32) + .38*sin(15.*x+time*.23);
  float drift = sin(6.*x+time*.21) + .32*cos(12.*x-time*.29);
  p.y += sin(3.14159*p.y) * sand * mix(.023*drift, .035*swell, near);

  vec3 color = texture(landscape, p).rgb;
  // Finas ondulações de areia acompanham o relevo e a luz rasante.
  float depth = p.y - nearRidge;
  float relief = exp(-abs(depth-.065)*10.) * smoothstep(.004,.04,depth);
  float ripples = sin(depth*530. + x*24. + 1.8*sin(x*17.+time*.26) - time*.32);
  color += vec3(.013,.019,.020) * relief * ripples;
  // Varia a matiz da luz sem apagar o contraste dos grãos de areia.
  float hue = .36*sin(time*.073 + 1.5*x) + .15*sin(time*.11 - 2.0*p.y);
  vec3 axis = vec3(.57735027);
  vec3 tinted = color*cos(hue) + cross(axis,color)*sin(hue)
              + axis*dot(axis,color)*(1.0-cos(hue));
  tinted += dot(color-tinted, vec3(.2126,.7152,.0722));
  pixel = vec4(clamp(tinted,0.0,1.0),1.);
}`;

function createRenderer(canvas, image, gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Dunas:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const time = gl.getUniformLocation(program, 'time');
  const crop = gl.getUniformLocation(program, 'crop');
  return seconds => {
    const width = canvas.parentElement.clientWidth, height = canvas.parentElement.clientHeight;
    const scale = Math.min(devicePixelRatio, 1920 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const ratio = (w / h) / (image.naturalWidth / image.naturalHeight);
    gl.uniform2f(crop, Math.min(1, ratio), Math.min(1, 1 / ratio));
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function initDunas(scene) {
  const image = scene.querySelector('img');
  const canvas = document.createElement('canvas');
  scene.append(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let render, frame, last = 0, seconds = 0;
  function draw(now) {
    if (!last || now - last >= 1000 / 30 - 1) {
      seconds += last ? Math.min(now - last, 100) / 1000 : 0;
      render(seconds);
      last = now;
      canvas.hidden = false;
      image.hidden = true;
    }
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    canvas.hidden = true;
    image.hidden = false;
    if (scene.hidden || document.hidden || reduced.matches || !image.naturalWidth || !scene.clientWidth) return;
    if (render === undefined) {
      const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, preserveDrawingBuffer:true});
      render = gl && createRenderer(canvas, image, gl);
    }
    if (render) frame = requestAnimationFrame(draw);
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    render = null;
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => { render = undefined; sync(); });
  image.addEventListener('load', sync);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(sync).observe(scene);
  new MutationObserver(sync).observe(scene, {attributes:true, attributeFilter:['hidden']});
  sync();
}
