/** Deshace un elemento en puntos de luz que vuelan hasta la casita del encabezado. Es solo un efecto: no toca los datos. */
export function chispas(origen: Element | null) {
    const casa = document.querySelector('.casita-mini');
    if (!origen || !casa || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = origen.getBoundingClientRect();
    const b = casa.getBoundingClientRect();
    const cv = document.createElement('canvas');
    const g = cv.getContext('2d');
    if (!g) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * d;
    cv.height = innerHeight * d;
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:90';
    document.body.append(cv);
    g.scale(d, d);
    const noche = document.documentElement.dataset.tema === 'oscuro';
    g.fillStyle = noche ? '#a9d6ff' : '#2f83dd';
    if (noche) g.globalCompositeOperation = 'lighter';

    const fin = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const puntos = Array.from({ length: 900 }, () => ({
        x: a.left + Math.random() * a.width,
        y: a.top + Math.random() * a.height,
        cx: (Math.random() - .5) * 420,
        cy: -60 - Math.random() * 200,
        t0: Math.random() * .45,
        r: .6 + Math.random() * 1.5,
    }));
    const inicio = performance.now();
    const cuadro = (ahora: number) => {
        const t = (ahora - inicio) / 1500;
        g.clearRect(0, 0, innerWidth, innerHeight);
        for (const p of puntos) {
            const u = Math.min(1, Math.max(0, (t - p.t0) / .55));
            if (u >= 1) continue;
            const e = u * u * (3 - 2 * u);
            const medio = 4 * e * (1 - e);
            g.globalAlpha = Math.min(1, (1 - u) * 1.6);
            g.beginPath();
            g.arc(p.x + (fin.x - p.x) * e + p.cx * medio * .5, p.y + (fin.y - p.y) * e + p.cy * medio * .5, p.r, 0, 7);
            g.fill();
        }
        if (t < 1.02) { requestAnimationFrame(cuadro); return; }
        cv.remove();
        casa.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.7) drop-shadow(0 0 18px var(--luz))' }, { filter: 'brightness(1)' }], 700);
    };
    requestAnimationFrame(cuadro);
}
