'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { Users, Search, UserCircle, MoreVertical, Key, Shield, Loader2, Check, X, UserPlus, UserCheck, UserX, RefreshCw } from 'lucide-react';
import Encabezado from '@/components/Encabezado';
import ModalCrearUsuario from '@/components/usuarios/ModalCrearUsuario';
import { fetchConSesion } from '@/lib/fetchConSesion';
import ModalEditarUsuario, { type PerfilUsuario } from '@/components/usuarios/ModalEditarUsuario';
import ModalEstadoUsuario from '@/components/usuarios/ModalEstadoUsuario';
import { ROLES } from '@/lib/roles';
import { CargaEnLinea } from '@/components/casita/Casita';

export default function UsuariosPage() {
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedUser, setSelectedUser] = useState<any>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [creando, setCreando] = useState(false);
    const [editando, setEditando] = useState<PerfilUsuario | null>(null);
    const [cambiandoEstado, setCambiandoEstado] = useState<(typeof users)[number] | null>(null);
    const [verInactivos, setVerInactivos] = useState(false);
    const [newRole, setNewRole] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [enviandoA, setEnviandoA] = useState<string | number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setLoading(true);
        setError(null);
        try {
            const { data, error: fetchError } = await supabase
                .from('Usuarios')
                .select('*')
                .order('nombres', { ascending: true });

            if (fetchError) {
                console.error('Error fetching users:', fetchError);
                setError(fetchError.message);
            } else if (data) {
                setUsers(data);
            }
        } catch (err: any) {
            console.error('Unexpected error in fetchUsers:', err);
            setError(err.message || 'Ocurrió un error inesperado al cargar los usuarios.');
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateRole = (user: (typeof users)[number]) => {
        setSelectedUser(user);
        setNewRole(user.rol);
        setIsModalOpen(true);
    };

    const saveRoleUpdate = async () => {
        if (!selectedUser) return;
        setIsSaving(true);
        try {
            const res = await fetchConSesion('/api/usuarios', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selectedUser.id, rol: newRole }),
            });
            if (res.ok) {
                await fetchUsers();
                setIsModalOpen(false);
            } else {
                const datos = await res.json().catch(() => null);
                alert(datos?.error || 'No se pudo cambiar el rol');
            }
        } catch {
            alert('No se pudo cambiar el rol. Revisa la conexión');
        } finally {
            setIsSaving(false);
        }
    };

    // El servidor busca el correo de la cuenta, que en algunos usuarios no es el mismo de `correo`
    const enviarRestablecimiento = async (user: any) => {
        if (!user.user_id) {
            alert('Este usuario no tiene cuenta para iniciar sesión. Créala con "Nuevo usuario" y el correo ' + (user.correo || 'de la persona'));
            return;
        }
        setEnviandoA(user.id);
        try {
            const res = await fetchConSesion('/api/usuarios/restablecer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: user.user_id }),
            });
            const respuesta = await res.json();
            alert(res.ok
                ? 'Correo de restablecimiento enviado a ' + respuesta.correo
                : 'Error: ' + (respuesta.error || 'No se pudo enviar el correo'));
        } catch {
            alert('No hay conexión. Revisa tu internet e intenta de nuevo');
        } finally {
            setEnviandoA(null);
        }
    };

    const inactivos = users.filter(user => !user.activo).length;
    const filteredUsers = users.filter(user => user.activo !== verInactivos && (
        `${user.nombres} ${user.apellidos}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.display_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.rol?.toLowerCase().includes(searchTerm.toLowerCase())
    ));

    return (
        <div className="min-h-screen bg-[var(--c-suave)] text-slate-800 font-sans pb-10">
            <Encabezado titulo="Gestión de Usuarios" volver={() => router.push('/configuracion')} etiquetaVolver="Volver" />

            <main className="pt-6 px-4 max-w-6xl mx-auto">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h2 className="text-3xl font-black text-brand tracking-tighter">Usuarios</h2>
                        <p className="text-slate-500 font-medium italic">Hay {users.length - inactivos} usuarios activos.</p>
                    </div>

                    <div className="flex gap-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Buscar por nombre o rol..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all w-full md:w-64 shadow-sm"
                            />
                        </div>
                        <button type="button" onClick={() => setCreando(true)} className="boton shrink-0">
                            <UserPlus />
                            Nuevo usuario
                        </button>
                    </div>
                </div>

                <div role="group" aria-label="Estado de los usuarios" className="mb-5 flex gap-2">
                    {[false, true].map(inactivo => (
                        <button
                            key={String(inactivo)}
                            type="button"
                            aria-pressed={verInactivos === inactivo}
                            onClick={() => setVerInactivos(inactivo)}
                            className={verInactivos === inactivo ? 'boton' : 'boton-2'}
                        >
                            {inactivo ? `Inactivos (${inactivos})` : `Activos (${users.length - inactivos})`}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <CargaEnLinea texto="Cargando usuarios..." />
                ) : error ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-white rounded-[2rem] border-2 border-dashed border-red-100 p-10 shadow-xl shadow-red-50">
                        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mb-4">
                            <X className="w-8 h-8 text-red-500" />
                        </div>
                        <h3 className="text-lg font-black text-slate-800 mb-2">Error al cargar usuarios</h3>
                        <p className="text-slate-500 text-sm mb-6 text-center max-w-md">{error}</p>
                        <button
                            onClick={fetchUsers}
                            className="px-6 py-3 bg-brand text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:bg-brand/90 transition-all shadow-lg flex items-center gap-2"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Reintentar
                        </button>
                    </div>
                ) : users.length > 0 && filteredUsers.length === 0 ? (
                    <p className="py-16 text-center text-slate-500">
                        {searchTerm
                            ? `No hay usuarios ${verInactivos ? 'inactivos' : 'activos'} con esa búsqueda.`
                            : `No hay usuarios ${verInactivos ? 'inactivos' : 'activos'}.`}
                    </p>
                ) : users.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-white rounded-[2rem] border-2 border-dashed border-slate-100 p-10">
                        <Users className="w-16 h-16 text-slate-200 mb-4" />
                        <h3 className="text-lg font-black text-slate-400">No hay usuarios registrados</h3>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredUsers.map((user, index) => (
                            <motion.div
                                key={user.id}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: index * 0.05 }}
                                className="bg-white p-5 rounded-[2rem] border border-white shadow-xl shadow-slate-200/50 flex items-start gap-4 relative overflow-hidden group"
                            >
                                <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => handleUpdateRole(user)} className="text-slate-400 hover:text-brand p-1">
                                        <MoreVertical className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="w-16 h-16 bg-slate-100 rounded-2xl shrink-0 flex items-center justify-center border-2 border-slate-50 overflow-hidden shadow-inner">
                                    {user.url_foto ? (
                                        <img src={user.url_foto} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <UserCircle className="w-10 h-10 text-slate-300" />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <h3 className="text-lg font-black text-slate-800 truncate leading-tight">
                                        {user.nombres} {user.apellidos}
                                    </h3>
                                    <p className="text-xs font-medium text-slate-400 truncate mb-3 italic">@{user.display_name || 'sin_usuario'}</p>

                                    <div className="flex flex-wrap gap-2">
                                        <span className="px-3 py-1 bg-slate-50 text-brand text-[10px] font-black uppercase rounded-full border border-slate-100 shadow-sm flex items-center gap-1">
                                            <Shield className="w-3 h-3" />
                                            {user.rol || 'USUARIO'}
                                        </span>
                                        <button
                                            onClick={() => setEditando(user)}
                                            className="px-3 py-1 bg-brand/5 text-brand hover:bg-brand hover:text-white text-[10px] font-black uppercase rounded-full transition-all border border-brand/10 shadow-sm"
                                        >
                                            EDITAR PERFIL
                                        </button>
                                        <button
                                            onClick={() => handleUpdateRole(user)}
                                            className="px-3 py-1 bg-brand/5 text-brand hover:bg-brand hover:text-white text-[10px] font-black uppercase rounded-full transition-all border border-brand/10 shadow-sm"
                                        >
                                            EDITAR ROL
                                        </button>
                                        <button
                                            onClick={() => enviarRestablecimiento(user)}
                                            disabled={enviandoA !== null || !user.activo}
                                            className="px-3 py-1 bg-slate-100 text-slate-500 hover:bg-slate-200 text-[10px] font-black uppercase rounded-full transition-all border border-slate-200 shadow-sm flex items-center gap-1 disabled:opacity-50"
                                        >
                                            {enviandoA === user.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Key className="w-3 h-3" />}
                                            RESET PASS
                                        </button>
                                        <button
                                            onClick={() => setCambiandoEstado(user)}
                                            className="px-3 py-1 bg-slate-100 text-slate-500 hover:bg-slate-200 text-[10px] font-black uppercase rounded-full transition-all border border-slate-200 shadow-sm flex items-center gap-1"
                                        >
                                            {user.activo ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                                            {user.activo ? 'INACTIVAR' : 'REACTIVAR'}
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                )}
            </main>

            {creando && <ModalCrearUsuario onCerrar={() => setCreando(false)} onCreado={fetchUsers} />}

            {editando && <ModalEditarUsuario key={editando.id} usuario={editando} onCerrar={() => setEditando(null)} onGuardado={fetchUsers} />}

            {cambiandoEstado && <ModalEstadoUsuario key={cambiandoEstado.id} usuario={cambiandoEstado} onCerrar={() => setCambiandoEstado(null)} onGuardado={fetchUsers} />}

            {/* Role Management Modal */}
            <AnimatePresence>
                {isModalOpen && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsModalOpen(false)}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 20 }}
                            className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
                        >
                            <div className="bg-brand p-5 text-white">
                                <h3 className="text-xl font-black tracking-tighter mb-0.5">Cambiar Rol</h3>
                                <p className="text-white/60 text-[11px] font-medium">Actualizando permisos de {selectedUser?.nombres}</p>
                            </div>

                            <div className="p-5">
                                <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-3 custom-scrollbar">
                                    {ROLES.map((role) => (
                                        <button
                                            key={role}
                                            onClick={() => setNewRole(role)}
                                            className={`w-full p-3 rounded-xl border-2 transition-all flex items-center justify-between group ${newRole === role
                                                ? 'border-brand bg-brand/5 text-brand'
                                                : 'border-slate-100 hover:border-slate-200 text-slate-600'
                                                }`}
                                        >
                                            <span className="font-extrabold uppercase text-[10px] tracking-wider">{role}</span>
                                            {newRole === role ? (
                                                <Check className="w-4 h-4" />
                                            ) : (
                                                <div className="w-4 h-4 border-2 border-slate-200 rounded-full group-hover:border-slate-300" />
                                            )}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex gap-2 mt-6">
                                    <button
                                        onClick={() => setIsModalOpen(false)}
                                        className="flex-1 py-3 bg-slate-100 text-slate-600 font-black uppercase text-[10px] tracking-widest rounded-xl hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
                                    >
                                        <X className="w-3 h-3" />
                                        Cancelar
                                    </button>
                                    <button
                                        onClick={saveRoleUpdate}
                                        disabled={isSaving}
                                        className="flex-1 py-3 bg-brand text-white font-black uppercase text-[10px] tracking-widest rounded-xl hover:bg-brand/90 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                                    >
                                        {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                        Guardar
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
