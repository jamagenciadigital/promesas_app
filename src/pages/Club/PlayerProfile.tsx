import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { 
  User, Calendar, Shield, MapPin, Phone, Mail, 
  Heart, Baby, FileText, Download, Printer, ArrowLeft,
  QrCode, Trophy, TrendingUp, CheckCircle2, X, Activity, Dumbbell, Ruler, Award
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext';
import { approveAthleteDocuments, rejectAthleteDocuments } from '../../lib/cartera';
import { PlayerTrainingsModal } from '../../components/Player/PlayerTrainingsModal';

export default function PlayerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [player, setPlayer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTrainingsModal, setShowTrainingsModal] = useState(false);

  // Stats State
  const [stats, setStats] = useState({
    partidosJugados: 0,
    porcentajeAsistencia: 0,
    promedioDesempeno: 0,
    totalSesiones: 0
  });

  // Validation States
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const [processing, setProcessing] = useState(false);

  const isAdmin = profile?.rol === 'admin_club' || profile?.rol === 'direccion_deportiva';

  const getDirectImageUrl = (url: string) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.includes('drive.google.com')) {
      const idMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1];
      if (idMatch) return `https://drive.google.com/thumbnail?id=${idMatch}&sz=w1000`;
    }
    if (trimmed.includes('dropbox.com')) {
      return trimmed.replace('www.dropbox.com', 'dl.dropboxusercontent.com').replace(/\?dl=\d/, '');
    }
    return trimmed;
  };

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return null;
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return isNaN(age) ? null : age;
  };

  const fetchPlayerStats = async (playerId: string) => {
    try {
      const { data: astData } = await supabase
        .from('asistencia')
        .select('estado, puntaje_total')
        .eq('deportista_id', playerId);

      if (astData && astData.length > 0) {
        const total = astData.length;
        const attended = astData.filter(a => ['presente', 'tarde'].includes(a.estado)).length;
        const rate = total > 0 ? Math.round((attended / total) * 100) : 0;
        const evals = astData.filter(a => ['presente', 'tarde'].includes(a.estado) && (a.puntaje_total || 0) > 0);
        const avgScore = evals.length > 0 ? Math.round(evals.reduce((acc, curr) => acc + (curr.puntaje_total || 0), 0) / evals.length) : 0;

        setStats({
          partidosJugados: attended,
          porcentajeAsistencia: rate,
          promedioDesempeno: avgScore,
          totalSesiones: total
        });
      }
    } catch (err) {
      console.error("Error fetching player stats:", err);
    }
  };

  const fetchPlayer = async () => {
    try {
      setLoading(true);
      setError(null);

      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '');
      const looksLikeUUID = (id || '').length > 20 && (id || '').includes('-');
      
      let query = supabase
        .from('deportistas')
        .select(`
          *,
          posicion:deportes_config_campos(valor),
          equipo:equipos!deportistas_equipo_id_fkey(nombre, nivel_habilidad),
          equipo2:equipos!deportistas_equipo_id_2_fkey(nombre),
          equipo3:equipos!deportistas_equipo_id_3_fkey(nombre),
          trayectorias:trayectorias_deportivas(*)
        `);

      if (isUUID || looksLikeUUID) {
        query = query.eq('id', id);
      } else {
        query = query.eq('numero_documento', id);
      }

      const { data, error: pErr } = await query.single();
      if (pErr) throw pErr;
      setPlayer(data);
      if (data?.id) {
        fetchPlayerStats(data.id);
      }
    } catch (err: any) {
      console.error("Error fetching player:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchPlayer();
  }, [id]);

  const handleApprove = async () => {
    try {
      setProcessing(true);
      await approveAthleteDocuments(player);
      alert("Deportista aprobado y cartera generada con éxito.");
      fetchPlayer();
    } catch (err: any) {
      alert(`Error al aprobar: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      alert("Por favor ingresa un motivo de rechazo.");
      return;
    }

    try {
      setProcessing(true);
      const athleteName = `${player.nombre_completo} ${player.apellidos || ''}`.trim();
      await rejectAthleteDocuments(player.id, athleteName, rejectionReason);
      alert("Rechazo procesado con éxito.");
      setRejectionReason('');
      setShowRejectionForm(false);
      fetchPlayer();
    } catch (err: any) {
      alert(`Error al rechazar: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0f172a]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--primary)]"></div>
      </div>
    );
  }

  if (!player) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 dark:bg-[#0f172a] p-4 text-center">
        <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic">Deportista no encontrado</h2>
        <Button onClick={() => navigate(-1)} className="mt-4 bg-[var(--primary)] text-black">Regresar</Button>
      </div>
    );
  }

  const profileUrl = window.location.href;
  const isElite = player?.equipo?.nivel_habilidad === 'Elite';
  const age = calculateAge(player.fecha_nacimiento);

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-[#0b0f19] pb-20 print:bg-white print:pb-0">
      {/* Barra de Herramientas (Oculta al imprimir) */}
      <div className="bg-white/80 dark:bg-[#111827]/80 backdrop-blur-md border-b border-gray-200 dark:border-white/5 py-4 sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto px-4 md:px-8 flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-xs font-black uppercase italic text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={18} /> Volver al Plantel
          </button>
          <div className="flex gap-3">
             <Button 
               onClick={() => setShowTrainingsModal(true)}
               className="bg-[var(--primary)] text-black border-0 px-5 rounded-2xl flex items-center gap-2 uppercase font-black italic text-xs h-11 shadow-lg hover:scale-105 transition-transform"
             >
               <Activity size={16} /> Entrenamientos
             </Button>
             <Button 
               onClick={handlePrint}
               className="bg-black text-[var(--primary)] dark:bg-[var(--primary)] dark:text-black border-0 px-5 rounded-2xl flex items-center gap-2 uppercase font-black italic text-xs h-11 shadow-lg"
             >
               <Printer size={16} /> Imprimir Ficha
             </Button>
          </div>
        </div>
      </div>

      <div id="ficha-deportista" className="max-w-6xl mx-auto p-4 md:p-8 space-y-8 print:m-0 print:p-4 print:max-w-none">
        {/* Alertas Administrativas de Validación */}
        {player.estado === 'pendiente_validacion' && (
          <div className="bg-amber-500/10 border border-amber-500/20 p-6 rounded-[32px] flex flex-col md:flex-row md:items-center justify-between gap-6 print:hidden">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-amber-500 text-white rounded-2xl shadow-lg shadow-amber-500/20">
                <Calendar size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black uppercase italic text-amber-600 dark:text-amber-400 leading-none">Validación de Documentos Pendiente</h3>
                <p className="text-xs font-bold text-amber-500/80 mt-1 uppercase tracking-widest">El equipo administrativo está revisando la información cargada.</p>
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-col gap-4 w-full md:w-auto">
                {!showRejectionForm ? (
                  <div className="flex gap-3">
                    <Button
                      onClick={handleApprove}
                      disabled={processing}
                      className="bg-emerald-500 hover:bg-emerald-600 text-white px-6 h-12 rounded-2xl uppercase font-black italic text-[10px] tracking-widest flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={14} /> Aprobar Registro
                    </Button>
                    <Button
                      onClick={() => setShowRejectionForm(true)}
                      disabled={processing}
                      variant="outline"
                      className="border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white px-6 h-12 rounded-2xl uppercase font-black italic text-[10px] tracking-widest flex items-center gap-1.5"
                    >
                      <X size={14} /> Rechazar
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 bg-white dark:bg-[#1e293b] p-4 rounded-2xl border border-gray-100 dark:border-white/5 w-full md:min-w-[320px]">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Motivo del rechazo</p>
                    <textarea
                      placeholder="Ej: Registro Civil no visible..."
                      className="w-full p-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/5 rounded-xl text-xs outline-none text-gray-900 dark:text-white h-20 resize-none focus:ring-2 focus:ring-red-500"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                    />
                    <div className="flex gap-2 justify-end">
                      <Button
                        onClick={() => { setShowRejectionForm(false); setRejectionReason(''); }}
                        variant="ghost"
                        className="h-8 px-3 rounded-lg text-[9px] uppercase font-black"
                      >
                        Cancelar
                      </Button>
                      <Button
                        onClick={handleReject}
                        disabled={processing || !rejectionReason.trim()}
                        className="bg-red-500 text-white h-8 px-4 rounded-lg text-[9px] uppercase font-black italic"
                      >
                        Enviar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {player.estado === 'rechazado' && (
          <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-[32px] flex items-center gap-4 print:hidden">
            <div className="p-3 bg-red-500 text-white rounded-2xl shadow-lg shadow-red-500/20">
              <FileText size={24} />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-black uppercase italic text-red-600 dark:text-red-400 leading-none">Documentación Rechazada</h3>
              <p className="text-xs font-bold text-red-500/80 mt-1 uppercase tracking-widest">Motivo: {player.observaciones_validacion || 'Documentos no válidos o incompletos.'}</p>
            </div>
          </div>
        )}

        {/* HERO BANNER ESTILO REAL MADRID (COLOR ASIGNADO AL SIDEBAR) */}
        <div 
          className="relative rounded-[44px] overflow-hidden shadow-2xl p-8 lg:p-12 text-white print:rounded-[32px] transition-all"
          style={{ backgroundColor: 'var(--club-sidebar-bg, var(--sidebar-bg, #182332))' }}
        >
          {/* Capa de Gradiente Glossy y Luces Ambientales de Fondo */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/50 pointer-events-none" />
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 blur-[100px] rounded-full pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-black/40 blur-[100px] rounded-full pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-center lg:items-end gap-10">
            {/* Foto del Deportista */}
            <div className="relative shrink-0">
              <div className="w-52 h-52 md:w-64 md:h-64 rounded-[40px] border-4 border-white/20 shadow-2xl overflow-hidden bg-slate-900/80 backdrop-blur-sm">
                {player.foto_url ? (
                  <img 
                    src={getDirectImageUrl(player.foto_url)} 
                    alt={player.nombre_completo}
                    className="w-full h-full object-cover object-top"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/assets/player_placeholder.png';
                    }}
                  />
                ) : (
                  <img 
                    src="/assets/player_placeholder.png" 
                    alt="Placeholder"
                    className="w-full h-full object-cover opacity-60"
                  />
                )}
              </div>
              <div className="absolute -bottom-3 -right-3 bg-white p-2.5 rounded-2xl shadow-xl print:hidden">
                <QRCodeSVG value={profileUrl} size={54} />
              </div>
            </div>

            {/* Nombre, Dorsal y Posición */}
            <div className="flex-1 text-center lg:text-left space-y-4 w-full">
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <Badge className="bg-[var(--primary)] text-black border-none font-black italic tracking-widest text-[10px] uppercase px-3.5 py-1 rounded-full">
                  Ficha Oficial • {player.genero || 'Deportista'}
                </Badge>
                {player.equipo?.nombre && (
                  <Badge variant="default" className="bg-white/10 backdrop-blur-md border border-white/20 text-white font-black italic tracking-widest text-[10px] uppercase px-3.5 py-1 rounded-full">
                    {player.equipo.nombre}
                  </Badge>
                )}
              </div>

              <div className="flex items-baseline justify-center lg:justify-start gap-4">
                <span className="text-6xl md:text-8xl font-black text-[var(--primary)] italic font-mono tracking-tighter drop-shadow-md">
                  #{player.dorsal || '---'}
                </span>
                <div>
                  <h1 className="text-4xl md:text-6xl font-black text-white italic uppercase tracking-tighter leading-none">
                    {player.apellidos}
                  </h1>
                  <p className="text-xl md:text-2xl font-extrabold text-white/80 italic uppercase tracking-tight mt-1">
                    {player.nombre_completo} {player.segundo_apellido || ''}
                  </p>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/15 text-xs font-black uppercase tracking-widest text-[var(--primary)] italic">
                  <Trophy size={14} /> {player.posicion?.valor || 'Deportista'}
                </div>
                {player.rh && (
                  <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/15 text-xs font-black uppercase tracking-widest text-white italic">
                    Rh: {player.rh}
                  </div>
                )}
              </div>

              {/* TARJETA DE ESTADÍSTICAS PRO (Estilo Real Madrid) */}
              <div className="pt-4">
                <div className="bg-slate-950/70 backdrop-blur-xl p-5 md:p-6 rounded-[28px] border border-white/10 shadow-2xl grid grid-cols-2 sm:grid-cols-4 gap-4 md:gap-6 text-center">
                  <div>
                    <p className="text-2xl md:text-3xl font-black text-white italic font-mono leading-none">{stats.partidosJugados}</p>
                    <p className="text-[9px] font-extrabold text-white/60 uppercase tracking-widest mt-1">Partidos / Entrenamientos</p>
                  </div>
                  <div>
                    <p className="text-2xl md:text-3xl font-black text-[var(--primary)] italic font-mono leading-none">{stats.porcentajeAsistencia}%</p>
                    <p className="text-[9px] font-extrabold text-white/60 uppercase tracking-widest mt-1">Eficacia Asistencia</p>
                  </div>
                  <div>
                    <p className="text-2xl md:text-3xl font-black text-emerald-400 italic font-mono leading-none">{stats.promedioDesempeno}%</p>
                    <p className="text-[9px] font-extrabold text-white/60 uppercase tracking-widest mt-1">Promedio Desempeño</p>
                  </div>
                  <div>
                    <p className="text-2xl md:text-3xl font-black text-white italic font-mono leading-none">{player.dorsal ? `#${player.dorsal}` : 'N/A'}</p>
                    <p className="text-[9px] font-extrabold text-white/60 uppercase tracking-widest mt-1">Dorsal Oficial</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CONTENIDO PRINCIPAL: BLOQUES LIMPIOS ESTILO REAL MADRID */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* TARJETA 1: DATOS PERSONALES (Exacto al diseño de la imagen) */}
          <section className="bg-white dark:bg-[#111827] p-8 rounded-[36px] shadow-sm border border-gray-100 dark:border-white/5 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
              <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">Datos personales</h2>
              <div className="p-2.5 bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] rounded-2xl">
                <User size={20} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Nombre Completo */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <User size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Nombre completo</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.nombre_completo} {player.apellidos} {player.segundo_apellido || ''}
                  </p>
                </div>
              </div>

              {/* Lugar de Nacimiento / Municipio */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Lugar de nacimiento</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.municipio || '---'} {player.departamento ? `(${player.departamento})` : ''}
                  </p>
                </div>
              </div>

              {/* Fecha de Nacimiento */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Calendar size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Fecha de nacimiento</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.fecha_nacimiento || '---'} {age !== null ? `(${age} años)` : ''}
                  </p>
                </div>
              </div>

              {/* Peso */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Dumbbell size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Peso</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.peso ? `${player.peso} kg.` : '---'}
                  </p>
                </div>
              </div>

              {/* Altura / Estatura */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Ruler size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Altura</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.estatura ? `${(Number(player.estatura) / 100).toFixed(2)} m. (${player.estatura} cm)` : '---'}
                  </p>
                </div>
              </div>

              {/* Documento ID */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <FileText size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Documento de Identidad</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.tipo_documento || 'CC'} {player.numero_documento}
                  </p>
                </div>
              </div>

              {/* EPS / Salud */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Shield size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">EPS / Salud</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.eps || '---'}
                  </p>
                </div>
              </div>

              {/* Colegio / Entidad Educativa */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Award size={18} />
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Entidad Educativa</p>
                  <p className="text-sm font-black text-gray-900 dark:text-white uppercase italic mt-0.5 leading-snug">
                    {player.colegio || '---'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* TARJETA 2: TRAYECTORIA (Exacto al diseño de la imagen) */}
          <section className="bg-white dark:bg-[#111827] p-8 rounded-[36px] shadow-sm border border-gray-100 dark:border-white/5 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
              <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">Trayectoria</h2>
              <div className="p-2.5 bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] rounded-2xl">
                <Activity size={20} />
              </div>
            </div>

            <div className="space-y-3">
              {player.trayectorias && player.trayectorias.length > 0 ? (
                player.trayectorias
                  .sort((a: any, b: any) => (b.es_actual ? 1 : -1))
                  .map((tray: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent hover:border-gray-200 dark:hover:border-white/10 transition-all">
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${tray.es_actual ? 'bg-emerald-500 shadow-md shadow-emerald-500/50' : 'bg-gray-300 dark:bg-gray-600'}`} />
                        <span className="text-sm font-black text-gray-900 dark:text-white uppercase italic">
                          {tray.equipo_nombre}
                        </span>
                        {tray.es_actual && (
                          <span className="text-[9px] font-black uppercase italic bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-md">
                            ACTUAL
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-gray-400 font-mono">
                        {tray.temporada_inicio} - {tray.temporada_fin || 'Presente'}
                      </span>
                    </div>
                  ))
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-md shadow-emerald-500/50" />
                      <span className="text-sm font-black text-gray-900 dark:text-white uppercase italic">
                        {player.equipo?.nombre || 'Club Oficial'}
                      </span>
                      <span className="text-[9px] font-black uppercase italic bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-md">
                        ACTUAL
                      </span>
                    </div>
                    <span className="text-xs font-bold text-gray-400 font-mono">2024 - Presente</span>
                  </div>
                  {player.equipo2 && (
                    <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-indigo-500" />
                        <span className="text-sm font-black text-gray-900 dark:text-white uppercase italic">
                          {player.equipo2.nombre} (Ascendido)
                        </span>
                      </div>
                      <span className="text-xs font-bold text-gray-400 font-mono">2024 - Presente</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* TARJETA 3: CONTACTO Y UBICACIÓN */}
          <section className="bg-white dark:bg-[#111827] p-8 rounded-[36px] shadow-sm border border-gray-100 dark:border-white/5 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
              <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">Contacto y Ubicación</h2>
              <div className="p-2.5 bg-blue-50 dark:bg-white/5 text-blue-600 dark:text-blue-400 rounded-2xl">
                <Phone size={20} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
                <div className="flex items-center gap-2 text-blue-500 text-xs font-extrabold uppercase">
                  <Phone size={14} /> Celular
                </div>
                <p className="text-base font-black text-gray-900 dark:text-white">{player.celular_deportista || '---'}</p>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
                <div className="flex items-center gap-2 text-purple-500 text-xs font-extrabold uppercase">
                  <Mail size={14} /> Correo Electrónico
                </div>
                <p className="text-base font-black text-gray-900 dark:text-white truncate">{player.email_deportista || '---'}</p>
              </div>

              <div className="sm:col-span-2 p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
                <div className="flex items-center gap-2 text-emerald-500 text-xs font-extrabold uppercase">
                  <MapPin size={14} /> Dirección Registrada
                </div>
                <p className="text-base font-black text-gray-900 dark:text-white uppercase italic">
                  {player.direccion || '---'} {player.barrio ? `• Barrio ${player.barrio}` : ''}
                </p>
              </div>
            </div>
          </section>

          {/* TARJETA 4: TUTOR LEGAL / EMERGENCIA */}
          <section className="bg-white dark:bg-[#111827] p-8 rounded-[36px] shadow-sm border border-gray-100 dark:border-white/5 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
              <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">Tutor y Emergencia</h2>
              <div className="p-2.5 bg-red-50 dark:bg-white/5 text-red-500 rounded-2xl">
                <Heart size={20} />
              </div>
            </div>

            <div className="space-y-4">
              {/* Tutor */}
              {player.tutor_nombre && (
                <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-black uppercase">
                    <Baby size={16} /> Tutor Legal Registrado
                  </div>
                  <p className="text-lg font-black text-gray-900 dark:text-white uppercase italic">
                    {player.tutor_nombre} {player.tutor_apellidos || ''}
                  </p>
                  <div className="flex flex-wrap gap-4 text-xs font-bold text-gray-600 dark:text-gray-300">
                    {player.tutor_celular && <span>📞 {player.tutor_celular}</span>}
                    {player.tutor_email && <span>✉️ {player.tutor_email}</span>}
                  </div>
                </div>
              )}

              {/* Emergencia */}
              <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-2">
                <div className="flex items-center gap-2 text-red-500 text-xs font-black uppercase">
                  <Heart size={16} /> En Caso de Emergencia Contactar a:
                </div>
                <p className="text-lg font-black text-gray-900 dark:text-white uppercase italic">
                  {player.emergencia_nombre || 'No registrado'}
                </p>
                <p className="text-xl font-black text-red-500 font-mono">
                  {player.emergencia_celular || '---'}
                </p>
              </div>
            </div>
          </section>

          {/* TARJETA 5: EXPEDIENTE DIGITAL */}
          {!isElite && (
            <section className="lg:col-span-2 bg-white dark:bg-[#111827] p-8 rounded-[36px] shadow-sm border border-gray-100 dark:border-white/5 space-y-6 print:hidden">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
                <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">Expediente Digital</h2>
                <div className="p-2.5 bg-emerald-50 dark:bg-white/5 text-emerald-500 rounded-2xl">
                  <FileText size={20} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Registro Civil', url: player.url_registro_civil },
                  { label: 'Documento ID', url: player.url_documento_id },
                  { label: 'Contrato Club', url: player.url_contrato },
                  { label: 'Certificado Salud', url: player.url_certificado_salud },
                  ...(player.viene_de_otro_club ? [{ label: 'Carta Traspaso', url: player.url_carta_traspaso }] : [])
                ].map((doc, idx) => (
                  <div key={idx} className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent hover:border-gray-200 dark:hover:border-white/10 transition-all">
                    <div className="flex items-center gap-3 truncate pr-2">
                      <FileText className="text-gray-400 shrink-0" size={18} />
                      <span className="text-xs font-black uppercase text-gray-700 dark:text-gray-300 truncate">{doc.label}</span>
                    </div>
                    {doc.url ? (
                      <a href={doc.url} target="_blank" rel="noreferrer" className="p-2 bg-[var(--primary)] text-black rounded-xl hover:scale-105 transition-transform shrink-0">
                        <Download size={16} />
                      </a>
                    ) : (
                      <span className="text-[9px] font-black uppercase text-gray-400 italic">Pendiente</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>

        {/* Footer para Impresión PDF */}
        <div className="hidden print:block pt-12 border-t-2 border-dashed border-gray-200 mt-20">
           <div className="flex justify-between items-end">
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Generado por</p>
                <p className="text-2xl font-black italic tracking-tighter">FICHAJE<span className="text-gray-400">APP</span></p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Fecha de Impresión</p>
                <p className="text-sm font-black italic">{new Date().toLocaleDateString()}</p>
              </div>
           </div>
        </div>
      </div>

      <PlayerTrainingsModal
        isOpen={showTrainingsModal}
        onClose={() => setShowTrainingsModal(false)}
        player={player}
      />

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page { size: auto; margin: 10mm; }
          body { visibility: hidden; -webkit-print-color-adjust: exact; background-color: white !important; }
          #ficha-deportista, #ficha-deportista * { visibility: visible; }
          #ficha-deportista { 
            position: absolute; 
            left: 0; 
            top: 0; 
            width: 100%; 
            padding: 0 !important;
            margin: 0 !important;
          }
          .dark { color-scheme: light !important; }
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          .print\\:bg-white { background-color: white !important; }
          .print\\:shadow-none { shadow: none !important; }
          .print\\:rounded-\\[32px\\] { border-radius: 32px !important; }
        }
      `}} />
    </div>
  );
}
