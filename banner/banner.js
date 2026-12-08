// Colour-field banner: fades between four scenes; the mouse reveals the real picture.
(() => {
const scenes = [
  {video:'9476', focus:[.5,.52]},
  {photo:'7827', focus:[.5,.65]},
  {video:'3537', focus:[.5,.55]},
  {photo:'8476', focus:[.5,.5]}
];
const box = document.querySelector('.banner'), canvas = box.querySelector('canvas'), video = box.querySelector('video');
const gl = canvas.getContext('webgl');
if (!gl) { box.style.background = 'center/cover url(banner/media/7827.jpg)'; canvas.remove(); return; }
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const vertex = 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}';
const fragment = `precision highp float;
uniform sampler2D img; uniform vec2 res, size, focus, mouse; uniform float t, presence;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);}
// WATER: change these to taste
const float SPEED = 1.0;      // how fast the water moves
const float STRENGTH = 0.75;   // how much it bends the picture
// height of the water surface: a few wave trains crossing, broken up by noise
float surface(vec2 p, float time){
  float n = noise(p*3.0 + vec2(time*0.25, -time*0.18));
  return sin(dot(p, vec2( 4.0, 22.0)) + time*1.7 + n*4.0)*0.50
       + sin(dot(p, vec2(-9.0, 35.0)) + time*2.3 + n*3.0)*0.30
       + sin(dot(p, vec2(17.0, 52.0)) + time*3.1 + n*5.0)*0.20;
}
void main(){
  vec2 s = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / res;
  vec2 vis = res / (size*max(res.x/size.x, res.y/size.y));
  vec2 uv = s*vis + (1.0-vis)*focus;
  vec2 asp = vec2(res.x/res.y, 1.0);
  vec2 sp = s*asp*vec2(0.8, 1.0);
  float time = t*SPEED, e = 0.004;
  float h = surface(sp, time);
  vec2 slope = vec2(surface(sp + vec2(e,0.0), time) - h, surface(sp + vec2(0.0,e), time) - h) / e;
  vec2 water = slope * 0.0016 * STRENGTH;
  vec2 q = vec2(noise(uv*2.0 + t*0.15), noise(uv*2.0 + 5.2 - t*0.13)) - 0.5;
  vec2 p = uv + water*vec2(0.7, 1.0) + q*0.07;
  vec3 c = vec3(0.0);
  for(int i=0;i<40;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+0.5)/40.0);
    c += texture2D(img, p + vec2(cos(a), sin(a)*size.x/size.y)*r*0.028).rgb; }
  c /= 40.0;
  c = mix(vec3(dot(c, vec3(0.299,0.587,0.114))), c, 1.4) + (hash(gl_FragCoord.xy)-0.5)*0.03;
  c += slope.y * 0.0022 * STRENGTH;   // light catching the wave crests
  float lens = (1.0 - smoothstep(0.22, 0.45, length((s - mouse)*asp))) * presence;
  c = mix(c, texture2D(img, uv).rgb, lens);
  gl_FragColor = vec4(c, 1.0);
}`;
const prog = gl.createProgram();
[[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, src]) => {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
});
gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const u = n => gl.getUniformLocation(prog, n);
gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
[gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

let index = +box.dataset.start || 0, current, ready = false, mouse = [.5,.5], seen = false, presence = 0;
box.addEventListener('pointermove', e => {
  const r = box.getBoundingClientRect();
  mouse = [(e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height]; seen = true;
});
box.addEventListener('pointerleave', () => seen = false);

function upload(source, w, h) {
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  gl.uniform2f(u('size'), w, h); gl.uniform2f(u('focus'), ...current.focus);
}
function show(i) {
  const o = current = scenes[i]; ready = false;
  const done = () => { ready = true; canvas.classList.add('on'); };
  if (o.video) {
    video.onloadeddata = () => { if (current === o) { upload(video, video.videoWidth, video.videoHeight); done(); } };
    video.src = `banner/media/${o.video}.mp4`;
    if (!reduce) video.play().catch(()=>{});
  } else {
    video.pause();
    const img = new Image();
    img.onload = () => { if (current === o) { upload(img, img.width, img.height); done(); } };
    img.src = `banner/media/${o.photo}.jpg`;
  }
}
function frame(ms) {
  if (ready) {
    // half resolution: the picture is blurred anyway, and it saves a lot of work
    const w = Math.round(box.clientWidth/2), h = Math.round(box.clientHeight/2);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    if (current.video && video.readyState >= 2) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    presence += ((seen ? 1 : 0) - presence) * .05;
    gl.uniform2f(u('res'), w, h); gl.uniform2f(u('mouse'), ...mouse);
    gl.uniform1f(u('t'), reduce ? 0 : ms/1000); gl.uniform1f(u('presence'), presence);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
}
show(index);
requestAnimationFrame(frame);
if (!reduce) setInterval(() => {
  if (document.hidden) return;
  canvas.classList.remove('on');
  setTimeout(() => show(index = (index+1) % scenes.length), 1200);
}, 9000);
})();
