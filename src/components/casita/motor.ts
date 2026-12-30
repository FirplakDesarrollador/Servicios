/**
 * La casita de FIRPLAK en 3D (WebGL2, sin librerías). Es el contorno oficial de
 * public/logo-firplak-casita.svg con volumen: de noche es vidrio que emite luz y de día es azul sólido.
 * El lienzo es transparente; el fondo lo pone la página.
 */

type Punto = [number, number];
type Vec3 = [number, number, number];

export interface OpcionesCasita {
    /** Alto del lienzo que ocupa la casita (0 a 1) */
    escala: number;
    /** Al montarse, se arma con puntos de luz */
    armar: boolean;
    /** Reflejo en el piso */
    reflejo: boolean;
    /** Cuadros por segundo: 60 en grande, 30 en los encabezados */
    fps: 30 | 60;
    /** Dónde queda la base de la casita, de 0 (abajo) a 1 (arriba) */
    centro?: number;
    /** Se puede girar arrastrando */
    girar?: boolean;
    /** Qué tan armada arranca, de 0 a 1 (para seguir donde iba la pantalla de carga anterior) */
    desde?: number;
}

export interface Casita {
    /** Naranja cuando algo está sobre la meta; azul en lo demás. Al cambiar se deshace y se vuelve a armar */
    alerta(si: boolean): void;
    /** Dibuja con más resolución mientras viaja desde la pantalla de carga */
    resolucion(factor: number): void;
    /** Qué tan armada está, de 0 a 1 */
    avance(): number;
    destruir(): void;
}

const TAU = Math.PI * 2;
const PUNTOS = 14000;

/* ── Modelo ───────────────────────────────────────────────────────────── */
const FORMA = ([
    [[[390, 22.5], [610, 22.5], [965.5, 977.5], [783.5, 977.5], [500, 215.5], [216.5, 977.5], [34.5, 977.5]], [[0, 1, 4], [1, 2, 3], [1, 3, 4], [0, 4, 5], [0, 5, 6]]],
    [[[500, 696], [605.5, 977.5], [394.5, 977.5]], [[0, 1, 2]]],
] as Array<[Punto[], number[][]]>).map(([p, t]) => [p.map(([x, y]) => [(x - 500) / 382, (977.5 - y) / 382] as Punto), t] as [Punto[], number[][]]);

/** Extruye el logo con el borde redondeado. Devuelve posición y normal intercaladas. */
function modelo(fondo: number, bisel: number, adentro: number, pasos = 7): Float32Array {
    const v: number[] = [];
    for (const [P, T] of FORMA) {
        const n = P.length;
        const lados = P.map((p, i) => {
            const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
            return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l] as Punto;
        });
        const mete = (i: number, d: number): Punto => {
            const a = lados[(i + n - 1) % n], c = lados[i], k = 1 + a[0] * c[0] + a[1] * c[1];
            return [P[i][0] - (a[0] + c[0]) / k * d, P[i][1] - (a[1] + c[1]) / k * d];
        };
        const perfil: number[][] = [];
        for (const s of [-1, 1]) for (let j = 0; j <= pasos; j++) {
            const f = (s < 0 ? pasos - j : j) / pasos * Math.PI / 2;
            perfil.push([adentro + bisel * (1 - Math.cos(f)), s * (fondo - bisel + bisel * Math.sin(f)), Math.cos(f), s * Math.sin(f)]);
        }
        for (let j = 0; j < perfil.length - 1; j++) for (let i = 0; i < n; i++) {
            const h = (i + 1) % n;
            const V = (k: number, w: number) => {
                const [d, z, c, s] = perfil[k], p = mete(w, d);
                return [p[0], p[1], z, lados[i][0] * c, lados[i][1] * c, s];
            };
            v.push(...V(j, i), ...V(j, h), ...V(j + 1, i), ...V(j + 1, i), ...V(j, h), ...V(j + 1, h));
        }
        for (const s of [1, -1]) for (const q of T) for (const w of q) v.push(...mete(w, adentro + bisel), s * fondo, 0, 0, s);
    }
    return new Float32Array(v);
}

const aleatorio = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** Reparte puntos por toda la superficie, ordenados por zona para que cada uno viaje poco. */
function muestra(v: Float32Array, azar: () => number): Float32Array {
    const n = v.length / 18, acumulado = new Float32Array(n);
    let total = 0;
    for (let i = 0; i < n; i++) {
        const o = i * 18;
        const b: Vec3 = [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]];
        const c: Vec3 = [v[o + 12] - v[o], v[o + 13] - v[o + 1], v[o + 14] - v[o + 2]];
        total += Math.hypot(b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]);
        acumulado[i] = total;
    }
    const puntos: Vec3[] = [];
    for (let j = 0; j < PUNTOS; j++) {
        const q = azar() * total;
        let lo = 0, hi = n - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (acumulado[m] < q) lo = m + 1; else hi = m; }
        let x = azar(), y = azar();
        if (x + y > 1) { x = 1 - x; y = 1 - y; }
        const o = lo * 18;
        puntos.push([0, 1, 2].map(c => v[o + c] + (v[o + 6 + c] - v[o + c]) * x + (v[o + 12 + c] - v[o + c]) * y) as Vec3);
    }
    puntos.sort((a, b) => a[0] - b[0]);
    const franja = Math.ceil(PUNTOS / 70), salida: number[] = [];
    for (let i = 0; i < PUNTOS; i += franja) for (const p of puntos.slice(i, i + franja).sort((a, b) => a[1] - b[1])) salida.push(...p);
    return new Float32Array(salida);
}

// Se calculan una sola vez y los comparten todas las pantallas
let geometria: { fuera: Float32Array; nucleo: Float32Array; puntos?: Float32Array; piso?: Float32Array; ruido?: Float32Array } | null = null;
function datos(conPuntos: boolean) {
    geometria ??= { fuera: modelo(.34, .055, 0), nucleo: modelo(.13, .03, .1) };
    if (conPuntos && !geometria.puntos) {
        const azar = aleatorio();
        geometria.puntos = muestra(geometria.fuera, azar);
        const piso = new Float32Array(PUNTOS * 3);
        for (let i = 0; i < PUNTOS; i++) {
            const g = azar() * TAU, r = .5 + Math.sqrt(azar()) * 1.9;
            piso.set([r * Math.cos(g), .02 + azar() * .1, r * Math.sin(g) * .8], i * 3);
        }
        geometria.piso = piso;
        geometria.ruido = Float32Array.from({ length: PUNTOS * 3 }, azar);
    }
    return geometria;
}

/* ── Sombreadores ─────────────────────────────────────────────────────── */
const VS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform vec4 K;uniform vec2 Y;uniform float F;out vec3 vn,vp,vo;
void main(){vo=p;vec3 q=vec3(p.x,p.y*F,p.z),m=vec3(n.x,n.y*F,n.z);float c=cos(Y.x),s=sin(Y.x);q=vec3(q.x*c+q.z*s,q.y-1.25,-q.x*s+q.z*c);m=vec3(m.x*c+m.z*s,m.y,-m.x*s+m.z*c);c=cos(Y.y);s=sin(Y.y);q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);m=vec3(m.x,m.y*c-m.z*s,m.y*s+m.z*c);
vn=m;vp=q;float w=9.5-q.z;gl_Position=vec4(q.x*K.x,q.y*K.y+K.z*w,1.4615*w-9.846,w);}`;
const FS = `#version 300 es
precision highp float;in vec3 vn,vp,vo;uniform vec3 col;uniform float fa,t,al,dia,F,sol,br;uniform vec2 M;out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){if(fa<1.&&h(floor(vo*46.))>fa)discard;if(sol>.5){o=vec4(0);return;}
vec3 v=normalize(vec3(0,0,9.5)-vp),n=normalize(vn);if(dot(n,v)<0.)n=-n;float d=max(dot(n,v),0.),f=pow(1.-d,2.6),L=max(dot(n,normalize(vec3(-.45+M.x*1.3,.8-M.y*.7,.6))),0.),e=pow(max(dot(reflect(-v,n),normalize(vec3(-.35+M.x*1.4,.6-M.y*.8,.7))),0.),26.);
float re=F<0.?exp(-vo.y*2.4)*.34:1.;
if(dia>.5){float g=smoothstep(-.1,2.6,vo.y);vec3 c=mix(col*.85,col*2.05,g*.75+L*.35);c=mix(c,mix(col*2.05,vec3(1),.55),f*.9);c+=smoothstep(.34,0.,abs(vo.x*.55+vo.y-(mod(t*.6,8.)-1.6)))*vec3(.2,.24,.28)*(F>0.?1.:0.);c+=e*.35+(br-1.)*.16;o=vec4(c,al*re);return;}
float li=.93+.07*sin(vo.y*170.-t*2.);vec3 c=col*(.055+.2*L*L+f*.84)*li+vec3(1)*(e*.5+pow(f,3.)*.38);float b=smoothstep(.07,.0,abs(vo.y-(mod(t*.42,4.6)-.6)));c+=col*b*.34*(F>0.?1.:0.);o=vec4(c*al*re*br,1.);}`;
const VP = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 q;layout(location=2) in vec3 r;uniform vec4 K;uniform vec2 Y;uniform float k,dp;out float va;
void main(){float e=clamp(k*1.7-r.x*.7,0.,1.);e=e*e*(3.-2.*e);vec3 z=mix(p,q,e);float u=sin(e*3.14159);z+=(r-.5)*u*.75;float g=u*.55;z.xz=mat2(cos(g),-sin(g),sin(g),cos(g))*z.xz;
float c=cos(Y.x),s=sin(Y.x);z=vec3(z.x*c+z.z*s,z.y-1.25,-z.x*s+z.z*c);c=cos(Y.y);s=sin(Y.y);z=vec3(z.x,z.y*c-z.z*s,z.y*s+z.z*c);float w=9.5-z.z;gl_Position=vec4(z.x*K.x,z.y*K.y+K.z*w,1.4615*w-9.846,w);gl_PointSize=dp*(1.2+r.y*1.7);va=.35+.65*r.z;}`;
const FP = `#version 300 es
precision highp float;in float va;uniform vec3 col;uniform float al,dia;out vec4 o;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float a=va*al*smoothstep(.5,.15,d);o=dia>.5?vec4(col,a):vec4(mix(col,vec3(1),.35)*a,1.);}`;
const VQ = `#version 300 es
out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;u=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const FG = `#version 300 es
precision highp float;in vec2 u;uniform sampler2D x;uniform vec2 d;out vec4 o;void main(){vec4 c=texture(x,u)*.2;for(int i=1;i<6;i++){float w=.16-float(i)*.024;c+=(texture(x,u+d*float(i))+texture(x,u-d*float(i)))*w;}o=c;}`;
const FC = `#version 300 es
precision highp float;in vec2 u;uniform sampler2D x;uniform float g;out vec4 o;void main(){vec2 b=smoothstep(vec2(0),vec2(.12),u)*smoothstep(vec2(0),vec2(.12),1.-u);o=vec4(texture(x,u).rgb*g*b.x*b.y,1);}`;

interface Programa { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

function programa(gl: WebGL2RenderingContext, v: string, f: string): Programa {
    const p = gl.createProgram();
    for (const [tipo, texto] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
        const s = gl.createShader(tipo);
        if (!s) continue;
        gl.shaderSource(s, texto);
        gl.compileShader(s);
        gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const u: Programa['u'] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const nombre = gl.getActiveUniform(p, i)?.name;
        if (nombre) u[nombre] = gl.getUniformLocation(p, nombre);
    }
    return { p, u };
}

/* ── Cursor ── Lo comparte toda casita que haya en pantalla: gira un poco hacia él y brilla más sobre un botón */
const cursor = { x: 0, y: 0, encima: false };
let oyentes = 0;
const alMover = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    cursor.x = e.clientX / innerWidth * 2 - 1;
    cursor.y = e.clientY / innerHeight * 2 - 1;
    cursor.encima = !!(e.target as Element | null)?.closest?.('button, a[href], [role="button"]');
};

/** Devuelve null si el equipo no tiene WebGL2: ahí se queda el logo plano. */
export function crearCasita(cv: HTMLCanvasElement, op: OpcionesCasita): Casita | null {
    const gl = cv.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return null;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const conPuntos = op.armar && !quieto;
    const g = datos(conPuntos);

    const solido = programa(gl, VS, FS), desenfoque = programa(gl, VQ, FG), suma = programa(gl, VQ, FC);
    const nube = conPuntos ? programa(gl, VP, FP) : null;
    const bufer = (d: Float32Array) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
        return b;
    };
    const mallas = [g.fuera, g.nucleo].map(d => {
        const va = gl.createVertexArray();
        gl.bindVertexArray(va);
        bufer(d);
        for (const j of [0, 1]) { gl.enableVertexAttribArray(j); gl.vertexAttribPointer(j, 3, gl.FLOAT, false, 24, j * 12); }
        return { va, n: d.length / 6 };
    });
    const vacio = gl.createVertexArray();
    const vaNube = gl.createVertexArray();
    const bPuntos = conPuntos && g.puntos ? bufer(g.puntos) : null;
    const bPiso = conPuntos && g.piso ? bufer(g.piso) : null;
    const bRuido = conPuntos && g.ruido ? bufer(g.ruido) : null;

    let bloom: { w: number; h: number; x: Array<{ t: WebGLTexture; f: WebGLFramebuffer }>; r: WebGLRenderbuffer } | null = null;
    const preparaBloom = (w: number, h: number) => {
        if (bloom && bloom.w === w && bloom.h === h) return bloom;
        if (bloom) { bloom.x.forEach(o => { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }); gl.deleteRenderbuffer(bloom.r); }
        const r = gl.createRenderbuffer();
        const x = [0, 1].map(i => {
            const t = gl.createTexture(), f = gl.createFramebuffer();
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
            for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, f);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
            if (!i) {
                gl.bindRenderbuffer(gl.RENDERBUFFER, r);
                gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
                gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
            }
            return { t, f };
        });
        return (bloom = { w, h, x, r });
    };

    let cuadroId = 0, ultimo = 0, k = conPuntos ? op.desde ?? 0 : 1, desdePiso = true, brillo = 1, sx = 0, sy = 0;
    let enAlerta = false, factor = 1, visible = true, giro = 0, vivo = true;
    let arrastre: { x: number; giro: number } | null = null;
    let color: Vec3 | null = null;

    const dibuja = (ms: number) => {
        if (!vivo) return;
        cuadroId = requestAnimationFrame(dibuja);
        if (document.hidden || !visible) return;
        if (op.fps === 30 && ms - ultimo * 1000 < 30) return;
        const t = ms / 1000, dt = Math.min(.12, t - ultimo || .016);
        ultimo = t;
        const cw = cv.clientWidth, ch = cv.clientHeight;
        if (!cw || !ch) return;
        if (k < 1) k = Math.min(1, k + dt / 1.7);
        if (!arrastre) giro *= Math.exp(-dt * 2.2);
        brillo += ((cursor.encima ? 1.2 : 1) - brillo) * (1 - Math.exp(-dt * 7));
        sx += (cursor.x - sx) * .05;
        sy += (cursor.y - sy) * .05;

        const D = Math.min(devicePixelRatio || 1, op.fps === 30 ? 2 : 1.75) * factor;
        const W = Math.max(2, Math.round(cw * D)), H = Math.max(2, Math.round(ch * D));
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        const dia = document.documentElement.getAttribute('data-tema') !== 'oscuro' ? 1 : 0;
        const meta: Vec3 = dia ? (enAlerta ? [.42, .17, .07] : [.106, .2, .3]) : (enAlerta ? [1, .5, .3] : [.56, .76, 1]);
        const paso = quieto ? 1 : 1 - Math.exp(-dt * 5);
        color = color ? color.map((q, i) => q + (meta[i] - q) * paso) as Vec3 : meta;
        const col = color;

        const S = Math.min(H * op.escala / 2.5, W * op.escala / 2.62), cen = op.centro ?? .5;
        const K = [S * 19 / W, S * 19 / H, cen * 2 - 1, 0];
        const yaw = (quieto ? -.42 : -.1 + Math.sin(t * .42) * .46) + giro + sx * .2, inc = .12 + sy * .05;
        const fa = k >= 1 ? 1 : Math.max(0, desdePiso ? 0 : 1 - k / .24, (k - .62) / .38);

        const mezcla = () => {
            if (dia) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        };
        const malla = (i: number, F: number, al: number, sol: number) => {
            if (fa <= 0) return;
            const u = solido.u;
            gl.useProgram(solido.p);
            gl.uniform4fv(u.K, K); gl.uniform2f(u.Y, yaw, inc); gl.uniform1f(u.F, F); gl.uniform3fv(u.col, col);
            gl.uniform1f(u.fa, fa); gl.uniform1f(u.t, quieto ? 1 : t); gl.uniform1f(u.al, al); gl.uniform1f(u.dia, dia);
            gl.uniform1f(u.sol, sol); gl.uniform1f(u.br, brillo * (op.fps === 30 && factor === 1 ? 1.3 : 1)); gl.uniform2f(u.M, sx, sy);
            gl.bindVertexArray(mallas[i].va);
            gl.drawArrays(gl.TRIANGLES, 0, mallas[i].n);
        };
        const cuerpo = (F: number) => {
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true); gl.depthFunc(gl.LESS); gl.colorMask(false, false, false, false);
            malla(0, F, 1, 1);
            gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
            malla(0, F, 1, 0);
            gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
        };
        const puntos = () => {
            if (k >= 1 || !nube) return;
            const u = nube.u;
            gl.useProgram(nube.p);
            gl.bindVertexArray(vaNube);
            [desdePiso ? bPiso : bPuntos, bPuntos, bRuido].forEach((b, l) => {
                gl.bindBuffer(gl.ARRAY_BUFFER, b);
                gl.enableVertexAttribArray(l);
                gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
            });
            gl.uniform4fv(u.K, K); gl.uniform2f(u.Y, yaw, inc); gl.uniform1f(u.k, Math.min(1, Math.max(0, (k - .08) / .76)));
            gl.uniform1f(u.dp, D); gl.uniform3fv(u.col, col); gl.uniform1f(u.dia, dia);
            gl.uniform1f(u.al, Math.min(1, k / .16) * Math.min(1, (1 - k) / .2) * (dia ? .75 : .42));
            gl.drawArrays(gl.POINTS, 0, PUNTOS);
        };

        gl.enable(gl.BLEND);
        if (!dia) {
            const div = op.fps === 30 && factor === 1 ? 2 : 4;
            const w = Math.max(1, Math.round(W / div)), h = Math.max(1, Math.round(H / div)), b = preparaBloom(w, h);
            gl.bindFramebuffer(gl.FRAMEBUFFER, b.x[0].f);
            gl.viewport(0, 0, w, h);
            gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            mezcla(); cuerpo(1); malla(1, 1, .45, 0); puntos();
            gl.disable(gl.BLEND);
            gl.useProgram(desenfoque.p); gl.bindVertexArray(vacio);
            for (let i = 0; i < 4; i++) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, b.x[1 - i % 2].f);
                gl.bindTexture(gl.TEXTURE_2D, b.x[i % 2].t);
                const e = i < 2 ? 1.2 : 2.6;
                gl.uniform2f(desenfoque.u.d, i % 2 ? 0 : e / w, i % 2 ? e / h : 0);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.enable(gl.BLEND);
        }
        gl.viewport(0, 0, W, H);
        gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        mezcla();
        if (op.reflejo) { cuerpo(-1); gl.clear(gl.DEPTH_BUFFER_BIT); }
        if (!dia) { malla(0, 1, .13, 0); malla(1, 1, .6, 0); }
        cuerpo(1);
        puntos();
        if (!dia && bloom) {
            gl.useProgram(suma.p); gl.bindVertexArray(vacio);
            gl.bindTexture(gl.TEXTURE_2D, bloom.x[0].t);
            gl.uniform1f(suma.u.g, .8);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
    };

    const ojo = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    ojo.observe(cv);
    if (!oyentes++) document.addEventListener('pointermove', alMover, { passive: true });

    const abajo = (e: PointerEvent) => { arrastre = { x: e.clientX, giro }; cv.setPointerCapture(e.pointerId); };
    const mueve = (e: PointerEvent) => { if (arrastre) giro = arrastre.giro + (e.clientX - arrastre.x) * .008; };
    const suelta = () => { arrastre = null; };
    if (op.girar) {
        cv.addEventListener('pointerdown', abajo);
        cv.addEventListener('pointermove', mueve);
        cv.addEventListener('pointerup', suelta);
        cv.addEventListener('pointercancel', suelta);
    }
    cuadroId = requestAnimationFrame(dibuja);

    return {
        alerta(si) {
            if (si === enAlerta) return;
            enAlerta = si;
            if (nube && k >= 1) { desdePiso = false; k = 0; }
        },
        resolucion(f) { factor = f; },
        avance: () => k,
        destruir() {
            vivo = false;
            cancelAnimationFrame(cuadroId);
            ojo.disconnect();
            if (!--oyentes) document.removeEventListener('pointermove', alMover);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        },
    };
}
