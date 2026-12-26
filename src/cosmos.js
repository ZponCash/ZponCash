// One full-screen shader. Scroll drives four numbers:
//   dive    0-1  fall from orbit into the star at the limb
//   descend 0-1  walk down the First Light gradient, cream to night
//   deep    0-1  approach a galaxy
//   open    0-1  the opening: ignition, then sunrise
const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`
const FRAG = `precision highp float;
uniform vec2 R,M;uniform float T,dive,descend,deep,open;uniform vec4 pulse;
const vec3 CREAM=vec3(.910,.918,.898),SKY=vec3(.298,.494,.863),BLUE=vec3(.157,.349,.761),DEEP=vec3(.094,.212,.529),NIGHT=vec3(.098,.114,.161);
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 ramp(float v){v=clamp(v,0.,1.)*4.;vec3 c=mix(CREAM,SKY,smoothstep(0.,1.,v));c=mix(c,BLUE,smoothstep(1.,2.,v));c=mix(c,DEEP,smoothstep(2.,3.,v));return mix(c,NIGHT,smoothstep(3.,4.,v));}
vec3 stars(vec2 p,float den,float seed){vec2 g=p*den,i=floor(g),f=fract(g)-.5;vec2 r=h2(i+seed);if(r.x<.80)return vec3(0.);
 vec2 o=(h2(i+seed+7.)-.5)*.7;float d=length(f-o),b=(r.x-.80)*5.;
 float tw=.72+.28*sin(T*(.6+r.y*2.2)+r.y*40.);float px=den/R.y;
 float s=smoothstep((1.1+b)*px,0.,d)*.95+exp(-d*d*(500.-300.*b))*.22*b;
 vec3 c=r.y<.33?vec3(.62,.82,1.):r.y<.6?vec3(1.,.86,.74):vec3(1.);return c*s*tw*(.35+.65*b);}
void main(){
 vec2 uv=gl_FragCoord.xy/R,p=(gl_FragCoord.xy-.5*R)/R.y;float asp=R.x/R.y;
 vec3 col=vec3(0.);float gr=h1(gl_FragCoord.xy+floor(T*12.)*vec2(3.1,1.7));
 float heroA=1.-smoothstep(.0,.02,descend);
 if(heroA>0.){
  vec2 n=vec2(-.375,.927),tg=vec2(n.y,-n.x);
  float R0=3.2;vec2 F=vec2(min(asp*.205,.42),-.12);
  F+=tg*M.x*.055+n*M.y*.008;
  float zo=exp(dive*dive*3.6);
  vec2 S=mix(F,vec2(0.,-.02),smoothstep(0.,.75,dive));
  vec2 q=(p-S)/zo;
  float d=length(q+n*R0)-R0,along=dot(q,tg);
  float lit=smoothstep(0.,1.,open*1.9-abs(along)*.75-.25);
  float reach=mix(.05,1.,lit);
  float t=d/reach+along*along*.10;
  vec3 sky=ramp(pow(max(t,0.)/.92,.62));
  sky=mix(NIGHT*.55,sky,mix(.25,1.,lit));
  float edge=.0035/zo*1.4;
  vec3 rim=vec3(.46,.25,.21);
  vec3 gnd=mix(NIGHT,rim,exp(d*17.)*lit*.85);
  gnd=mix(gnd,DEEP*.95,smoothstep(-.28,-.85,d)*.55*lit);
  float up=smoothstep(-edge-.012*lit,edge+.012*lit,d);
  float sp=(vn(gl_FragCoord.xy*.55+T*2.)-.5)*.10+(gr-.5)*.16;
  sky+=sky*sp*(1.-smoothstep(.0,.06,-d))*smoothstep(1.,.2,t)*1.5;
  col=mix(gnd,sky,up);
  float dark=1.-smoothstep(.25,.75,dot(col,vec3(.3,.5,.2)));
  vec2 par=M*.006;
  vec3 st=stars((p-S)/exp(dive*1.1)+par,13.,1.)+stars((p-S)/exp(dive*1.9)+par*2.2,8.,31.)+stars((p-S)/exp(dive*2.7)+par*4.,4.5,77.);
  // stars near the pointer wake up
  float near=exp(-pow(length(p-vec2(M.x*asp*.5,M.y*.5)),2.)*22.);
  col+=st*dark*(.75+near*1.6)*smoothstep(0.,.5,open);
  // the star
  vec2 s=p-S;float l=length(s),ig=smoothstep(0.,.35,open),fl=1.+.035*sin(T*2.3)+.025*sin(T*5.1);
  float grow=1.+dive*5.;
  col+=vec3(1.,.985,.95)*(.0011*grow*grow/(l*l+.0009*grow))*ig*fl*.55;
  float len=mix(9.,4.2,smoothstep(.1,.6,open));
  float hs=exp(-abs(s.y)*(620./grow))*exp(-abs(s.x)*len*1.15),vs=exp(-abs(s.x)*(520./grow))*exp(-abs(s.y)*len);
  vec3 iris=mix(vec3(.95,1.,.86),vec3(.70,.92,.52),smoothstep(.05,.18,l));iris=mix(iris,vec3(.85,.5,.40),smoothstep(.18,.36,l));
  vec2 dg=vec2(s.x+s.y,s.x-s.y)*.7071;float ds=exp(-abs(dg.x)*760.)*exp(-abs(dg.y)*17.)+exp(-abs(dg.y)*760.)*exp(-abs(dg.x)*17.);
  col+=(iris*(hs+vs)*.95+vec3(1.,.93,.85)*ds*.45)*ig*fl;
  col+=SKY*exp(-l*7.)*.18*ig;
  // ignition flash
  col+=CREAM*exp(-pow((open-.22)*9.,2.))*exp(-l*5.)*.9;
  col=mix(col,CREAM,smoothstep(.62,.97,dive));
 }
 if(heroA<1.||dive>.9){
  float v=descend+(.5-uv.y)*.26*smoothstep(0.,.12,descend);
  vec3 f=ramp(v);
  // faint sky at the edges of the light field
  float w=fbm(uv*vec2(asp,1.)*1.3+vec2(T*.012,0.));
  f=mix(f,mix(CREAM,SKY,.32),smoothstep(.42,.8,w)*.42*(1.-smoothstep(0.,.1,descend)));
  f+=f*((gr-.5)*.11)*smoothstep(.05,.4,v);
  float dk=smoothstep(.55,.95,v);
  float z=exp(deep*1.2);
  vec2 sp2=p+M*.006;
  f+=(stars(sp2/exp(descend*.8+deep*.5),12.,3.)+stars(sp2/exp(descend*1.3+deep*.9)+.3,7.,53.))*dk*.8;
  if(deep>.001){
   // galaxy, tilted, growing with scroll
   vec2 c=vec2(min(asp*.2,.40),.09+.10*deep);
   vec2 g=p-c-M*.012;float a=-.42;g=mat2(cos(a),-sin(a),sin(a),cos(a))*g;g.y*=2.5;
   g/=.17*exp(deep*1.35);
   float r=length(g),th=atan(g.y,g.x)+T*.018;
   float arm=.5+.5*cos(2.*(th+2.7*log(r+.08)));
   vec2 rot=vec2(cos(T*.018)*g.x-sin(T*.018)*g.y,sin(T*.018)*g.x+cos(T*.018)*g.y);
   float dust=fbm(rot*3.2+4.);float fine=fbm(rot*9.);
   float disc=exp(-r*1.55);
   vec3 gal=mix(DEEP,SKY,smoothstep(1.4,.35,r))*disc*(.35+1.9*pow(arm,2.2)*(.35+dust))*(.55+fine*.9);
   gal+=CREAM*exp(-r*r*34.)*.62+vec3(.95,.80,.72)*exp(-r*5.2)*.42;
   gal*=1.-.55*smoothstep(.45,.75,dust)*smoothstep(.15,.5,r)*exp(-r*.7);
   gal+=(stars(rot,26.,9.)+stars(rot+.4,15.,19.))*(.25+pow(arm,2.)*1.3)*exp(-r*.8);
   gal=1.-exp(-gal*1.25);f+=gal*smoothstep(0.,.35,deep)*(1.-f*.5);
   f+=stars(p/z+.7,5.,91.)*.7*deep;
  }
  col=mix(f,col,heroA*(1.-smoothstep(.94,1.,dive)));
 }
 // click ripple
 if(pulse.w>0.){float l=length(p-pulse.xy),r=pulse.z*.9;col+=mix(SKY,CREAM,.4)*exp(-pow((l-r)*26.,2.))*.35*pulse.w;}
 col+=(gr-.5)*.016;
 gl_FragColor=vec4(col,1.);}`

export function createCosmos(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  const state = { dive: 0, descend: 0, deep: 0, open: 0, mx: 0, my: 0, still: false }
  if (!gl) return { state, ok: false, ripple() {}, start() {} }
  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog); gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const u = Object.fromEntries(['R', 'M', 'T', 'dive', 'descend', 'deep', 'open', 'pulse'].map((k) => [k, gl.getUniformLocation(prog, k)]))

  let scale = Math.min(devicePixelRatio || 1, 1.5), slow = 0, last = 0, key = ''
  const cur = { mx: 0, my: 0, dive: 0, descend: 0, deep: 0 }
  const pulse = { x: 0, y: 0, t: 9 }
  const size = () => { canvas.width = Math.round(innerWidth * scale); canvas.height = Math.round(innerHeight * scale); gl.viewport(0, 0, canvas.width, canvas.height); key = '' }
  size(); addEventListener('resize', size)

  function frame(now) {
    requestAnimationFrame(frame)
    const dt = Math.min(100, now - last); last = now
    if (document.hidden) return
    // drop resolution once if the GPU cannot keep up
    if (dt > 30 && now > 4000) { if (++slow > 50 && scale > .8) { scale = Math.max(.75, scale * .75); slow = 0; size() } } else slow = Math.max(0, slow - 1)
    const k = state.still ? 1 : 1 - Math.exp(-dt / 110)
    for (const n of ['mx', 'my', 'dive', 'descend', 'deep']) cur[n] += (state[n] - cur[n]) * k
    pulse.t += dt / 1000
    const flat = cur.dive > .985 && cur.descend < .004 // light field barely moves
    const id = flat || state.still ? [cur.dive, cur.descend, cur.deep, state.open].map((v) => v.toFixed(4)) + (state.still ? '' : Math.floor(now / 120)) : ''
    if (id && id === key) return
    key = id
    gl.uniform2f(u.R, canvas.width, canvas.height); gl.uniform2f(u.M, cur.mx, cur.my)
    gl.uniform1f(u.T, state.still ? 12 : now / 1000 % 3600)
    for (const n of ['dive', 'descend', 'deep']) gl.uniform1f(u[n], cur[n])
    gl.uniform1f(u.open, state.open)
    gl.uniform4f(u.pulse, pulse.x, pulse.y, pulse.t, Math.max(0, 1 - pulse.t / 1.4))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return {
    state, ok: true,
    ripple(x, y) { pulse.x = (x - innerWidth / 2) / innerHeight; pulse.y = (innerHeight / 2 - y) / innerHeight; pulse.t = 0 },
    start() { requestAnimationFrame(frame) },
  }
}
