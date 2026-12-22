'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import {
  LogOut as LogOutIcon,
  Bell,
  BellPlus,
  CheckCircle2,
  Link
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { modulosVisibles, nombreDe, rutaDe } from '@/lib/modulos';
import { borrarBorradores } from '@/lib/useBorrador';
import { CargaCasita, CasitaGrande, CasitaPlana } from '@/components/casita/Casita';

// Como en el Dock de Mac: los iconos cercanos al cursor crecen y se encienden (--k va de 0 a 1)
const acercaIconos = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType === 'touch') return;
  const { clientX, clientY } = e;
  e.currentTarget.querySelectorAll<HTMLElement>('.modulo').forEach(m => {
    const r = m.getBoundingClientRect();
    const d = Math.hypot(clientX - r.left - r.width / 2, (clientY - r.top - r.height / 2) * 1.3);
    m.style.setProperty('--k', Math.exp(-((d / 110) ** 2)).toFixed(3));
  });
};
const sueltaIconos = (e: React.PointerEvent<HTMLElement>) =>
  e.currentTarget.querySelectorAll<HTMLElement>('.modulo').forEach(m => m.style.setProperty('--k', '0'));

export default function Home() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [permissions, setPermissions] = useState<string[]>([]);
  const router = useRouter();
  const [currentTime, setCurrentTime] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [portalType, setPortalType] = useState<string | null>(null);
  const perfilPedido = useRef(false);

  useEffect(() => {
    setPortalType(localStorage.getItem('portalType'));
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const checkUser = async () => {
      // Security timeout to prevent getting stuck in loading state (5 seconds)
      const timeoutId = setTimeout(() => {
        setLoading(false);
      }, 5000);

      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!session) {
          router.push('/login');
          return;
        }

        setUser(session.user);

        perfilPedido.current = true;
        const { data: userData, error: profileError } = await supabase
          .from('Usuarios')
          .select('*')
          .eq('user_id', session.user.id)
          .single();

        if (profileError && profileError.code !== 'PGRST116') {
          console.error('Error fetching profile:', profileError.message);
        }

        if (userData) {
          setProfile(userData);

          // Usar los permisos definidos en la base de datos para este usuario
          setPermissions(userData.acceso_a_modulos || []);
        }
      } catch (error) {
        console.error('Auth verification failed:', error);
        // On error, we still need to stop loading so the user isn't stuck
        // They will likely be redirect by the auth listener if session is truly invalid
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    };

    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.push('/login');
      } else {
        setUser(session.user);
        // Only fetch profile if we don't have it yet to avoid redundant loads
        if (!perfilPedido.current) {
          perfilPedido.current = true;
          supabase.from('Usuarios')
            .select('*')
            .eq('user_id', session.user.id)
            .single()
            .then(({ data }) => { 
              if (data) {
                setProfile(data);
                setPermissions(data.acceso_a_modulos || []);
              }
            });
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  const handleSignOut = async () => {
    borrarBorradores();
    await supabase.auth.signOut();
    localStorage.removeItem('portalType');
    router.push('/login');
  };

  const copyFormLink = async () => {
    const formUrl = `${window.location.origin}/formulario-cliente`;
    try {
      await navigator.clipboard.writeText(formUrl);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (err) {
      console.error('Error copying to clipboard:', err);
    }
  };

  if (loading) {
    return <CargaCasita />;
  }

  if (!user) return null;

  const fullName = profile?.nombres && profile?.apellidos
    ? `${profile.nombres} ${profile.apellidos}`
    : profile?.display_name || user.email?.split('@')[0];

  const userRole = profile?.rol || 'USUARIO';
  const userPhoto = profile?.url_foto || null;
  const defaultPhoto = 'https://lnphhmowklqiomownurw.supabase.co/storage/v1/object/public/publico/fotos/withoutphoto.png';

  const isCliente = portalType === 'cliente';

  const modulos = modulosVisibles(permissions, isCliente);

  return (
    <div className="inicio">
      <header className="inicio-cabeza">
        <div className="flex items-center gap-2.5">
          <CasitaPlana className="h-6 w-6 text-[var(--c-navy-texto)]" />
          <span className="text-[15px] font-medium">FIRPLAK <span className="font-normal text-[var(--c-apagado)] max-sm:hidden">Servicios</span></span>
        </div>
        <span className="text-base font-medium tabular-nums">{currentTime}</span>
        <div className="flex items-center justify-end gap-1">
          <button className="w-11 h-11 flex items-center justify-center rounded-full">
            <BellPlus className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </button>
          <button className="w-11 h-11 flex items-center justify-center rounded-full">
            <Bell className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </button>
          <button onClick={handleSignOut} aria-label="Cerrar sesión" className="w-11 h-11 flex items-center justify-center rounded-full">
            <LogOutIcon className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </button>
        </div>
      </header>

      <CasitaGrande className="inicio-casita" escala={.72} centro={.5} />

      <main className="inicio-cuerpo">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          className="inicio-hola"
        >
          <h1>{isCliente ? '¡Bienvenido Cliente Firplak!' : '¡Bienvenido!'}</h1>
          <div className="inicio-perfil">
            <span className="relative shrink-0">
              <img
                src={userPhoto || defaultPhoto}
                alt={fullName}
                className="w-12 h-12 rounded-full object-cover"
                onError={(e: any) => { e.target.src = defaultPhoto; }}
              />
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[var(--e-progreso)] ring-2 ring-[var(--lienzo)]" />
            </span>
            <span className="min-w-0 text-left">
              <span className="block text-base font-medium truncate">{fullName}</span>
              <span className="block text-sm text-[var(--c-apagado)] truncate">{user.email}</span>
              <span className="inicio-rol">{userRole.replace(/_/g, ' ').toLowerCase()}</span>
            </span>
          </div>

          {/* El enlace del formulario no aplica para clientes */}
          {!isCliente && (
            <button onClick={copyFormLink} className="boton" title="Copiar enlace para enviar a clientes">
              <Link aria-hidden /> Copiar enlace del formulario de cliente
            </button>
          )}
        </motion.section>

        <nav className="inicio-modulos" aria-label="Módulos" onPointerMove={acercaIconos} onPointerLeave={sueltaIconos}>
          {modulos.map((modulo, index) => (
            <motion.button
              key={modulo.titulo}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + index * 0.025, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              onClick={() => router.push(rutaDe(modulo, isCliente))}
              className="modulo rounded-2xl"
            >
              <span className="modulo-icono" aria-hidden="true">
                <modulo.icono strokeWidth={1.5} />
              </span>
              <span>{nombreDe(modulo, isCliente)}</span>
            </motion.button>
          ))}
        </nav>

        <footer className="inicio-pie">FIRPLAK S.A. &copy; 2026</footer>
      </main>

      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            role="status"
            className="fixed bottom-8 right-8 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-brand text-white text-[15px] font-medium shadow-[0_0_40px_-8px_var(--luz)]"
          >
            <CheckCircle2 className="w-[18px] h-[18px]" />
            <span>¡Enlace copiado al portapapeles!</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
