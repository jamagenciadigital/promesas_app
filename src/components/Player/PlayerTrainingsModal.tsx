import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Modal } from '../ui/Modal';
import { 
  Calendar, Clock, CheckCircle2, XCircle, AlertCircle, 
  Activity, Filter, Trophy, Target, FileText, ChevronRight, Check
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface PlayerTrainingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: any;
}

export function PlayerTrainingsModal({ isOpen, onClose, player }: PlayerTrainingsModalProps) {
  const [loading, setLoading] = useState(true);
  const [trainings, setTrainings] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  useEffect(() => {
    if (isOpen && player?.id) {
      fetchTrainings();
    }
  }, [isOpen, player?.id]);

  const fetchTrainings = async () => {
    try {
      setLoading(true);

      // 1. Fetch attendance records for this player
      const { data: asistenciasData, error: astErr } = await supabase
        .from('asistencia')
        .select(`
          *,
          evento:agenda_deportiva(*)
        `)
        .eq('deportista_id', player.id);

      if (astErr) console.error("Error fetching asistencia:", astErr);

      // 2. Fetch agenda events for player's teams
      const teamIds = [player.equipo_id, player.equipo_id_2, player.equipo_id_3].filter(Boolean);
      let agendaData: any[] = [];

      if (teamIds.length > 0) {
        const { data: agendaEvents, error: agErr } = await supabase
          .from('agenda_deportiva')
          .select('*')
          .in('equipo_id', teamIds)
          .order('fecha', { ascending: false });

        if (agErr) console.error("Error fetching agenda:", agErr);
        if (agendaEvents) agendaData = agendaEvents;
      }

      // 3. Merge agenda events with attendance records
      const mergedMap = new Map<string, any>();

      // First add all agenda items
      agendaData.forEach((evt) => {
        const evtDate = evt.fecha;
        const isFuture = new Date(evtDate + 'T23:59:59') >= new Date();
        
        mergedMap.set(evt.id, {
          id: `evt-${evt.id}`,
          evento_id: evt.id,
          titulo: evt.titulo || 'Entrenamiento',
          fecha: evt.fecha,
          hora_inicio: evt.hora_inicio,
          hora_fin: evt.hora_fin,
          ubicacion: evt.ubicacion || evt.lugar || 'Campo de Entrenamiento',
          tipo: evt.tipo || 'Entrenamiento',
          estado: isFuture ? 'programado' : 'sin_registro',
          puntaje_total: null,
          evaluaciones: null,
          notas: null
        });
      });

      // Then overwrite/augment with actual attendance records
      (asistenciasData || []).forEach((ast) => {
        const evt = ast.evento;
        const evtId = ast.evento_id || (evt ? evt.id : `ast-${ast.id}`);

        mergedMap.set(evtId, {
          id: `ast-${ast.id}`,
          evento_id: ast.evento_id,
          titulo: evt?.titulo || 'Entrenamiento Oficial',
          fecha: evt?.fecha || ast.created_at?.split('T')[0] || new Date().toISOString().split('T')[0],
          hora_inicio: evt?.hora_inicio,
          hora_fin: evt?.hora_fin,
          ubicacion: evt?.ubicacion || evt?.lugar || 'Sede Club',
          tipo: evt?.tipo || 'Entrenamiento',
          estado: ast.estado, // 'presente', 'tarde', 'ausente', 'excusa'
          puntaje_total: ast.puntaje_total,
          evaluaciones: ast.evaluaciones,
          notas: ast.notas
        });
      });

      const allTrainings = Array.from(mergedMap.values()).sort((a, b) => 
        new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
      );

      setTrainings(allTrainings);
    } catch (err) {
      console.error("Error loading player trainings:", err);
    } finally {
      setLoading(false);
    }
  };

  // Extract unique months for filtering
  const monthsOptions = Array.from(
    new Set(
      trainings
        .map((t) => t.fecha ? t.fecha.substring(0, 7) : null)
        .filter(Boolean)
    )
  ).sort().reverse();

  const getMonthLabel = (yyyyMm: string) => {
    const [year, month] = yyyyMm.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, 1);
    const monthName = date.toLocaleString('es-ES', { month: 'long' });
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`;
  };

  // Filter trainings
  const filteredTrainings = trainings.filter((t) => {
    const matchesMonth = selectedMonth === 'all' || (t.fecha && t.fecha.startsWith(selectedMonth));
    const matchesStatus = 
      selectedStatus === 'all' ||
      (selectedStatus === 'asistidos' && ['presente', 'tarde'].includes(t.estado)) ||
      (selectedStatus === 'programados' && t.estado === 'programado') ||
      (selectedStatus === 'ausentes' && t.estado === 'ausente');
    return matchesMonth && matchesStatus;
  });

  // Calculate KPIs based on filtered (or month-selected) dataset
  const monthFiltered = trainings.filter(t => selectedMonth === 'all' || (t.fecha && t.fecha.startsWith(selectedMonth)));
  
  const totalAgendados = monthFiltered.length;
  const cantAsistidos = monthFiltered.filter(t => ['presente', 'tarde'].includes(t.estado)).length;
  const cantAusentes = monthFiltered.filter(t => t.estado === 'ausente').length;
  const cantProgramados = monthFiltered.filter(t => t.estado === 'programado').length;

  const totalConcluidos = cantAsistidos + cantAusentes;
  const porcentajeAsistencia = totalConcluidos > 0 ? Math.round((cantAsistidos / totalConcluidos) * 100) : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title=""
      maxWidth="max-w-5xl"
    >
      <div className="space-y-6 py-2">
        {/* Header Modal */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-white/5 pb-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-[var(--primary)] text-black rounded-2xl shadow-lg">
              <Activity size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight leading-none">
                Historial de Entrenamientos
              </h2>
              <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mt-1">
                Deportista: <span className="text-[var(--primary)]">{player?.nombre_completo} {player?.apellidos}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Resumen KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-3xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5">
            <p className="text-xs font-extrabold text-gray-400 uppercase tracking-widest">Total Agendados</p>
            <p className="text-3xl font-black text-gray-900 dark:text-white italic font-mono mt-1">{totalAgendados}</p>
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block mt-1">
              {cantProgramados} pendientes por realizar
            </span>
          </div>

          <div className="p-4 rounded-3xl bg-emerald-500/10 border border-emerald-500/20">
            <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">Asistió / Presentó</p>
            <p className="text-3xl font-black text-emerald-500 italic font-mono mt-1">{cantAsistidos}</p>
            <span className="text-[9px] font-bold text-emerald-600/70 dark:text-emerald-400/70 uppercase tracking-wider block mt-1">
              {porcentajeAsistencia}% de cumplimiento
            </span>
          </div>

          <div className="p-4 rounded-3xl bg-red-500/10 border border-red-500/20">
            <p className="text-xs font-extrabold text-red-600 dark:text-red-400 uppercase tracking-widest">Inasistencias</p>
            <p className="text-3xl font-black text-red-500 italic font-mono mt-1">{cantAusentes}</p>
            <span className="text-[9px] font-bold text-red-600/70 dark:text-red-400/70 uppercase tracking-wider block mt-1">
              Ausencias registradas
            </span>
          </div>

          <div className="p-4 rounded-3xl bg-indigo-500/10 border border-indigo-500/20">
            <p className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">Eficacia Asistencia</p>
            <p className="text-3xl font-black text-indigo-500 italic font-mono mt-1">{porcentajeAsistencia}%</p>
            <span className="text-[9px] font-bold text-indigo-600/70 dark:text-indigo-400/70 uppercase tracking-wider block mt-1">
              Promedio general
            </span>
          </div>
        </div>

        {/* Filtros por Mes y Estado */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gray-100 dark:border-white/5">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-gray-500 dark:text-gray-400">
            <Filter size={16} /> Filtros:
          </div>

          <div className="flex flex-wrap gap-3 w-full sm:w-auto">
            {/* Filtro de Mes */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase text-gray-400">Mes:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-white dark:bg-[#1e293b] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs rounded-xl px-3 py-2 outline-none font-bold focus:ring-2 focus:ring-[var(--primary)]"
              >
                <option value="all">Todos los meses</option>
                {monthsOptions.map((m) => (
                  <option key={m} value={m}>
                    {getMonthLabel(m!)}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro por Estado */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase text-gray-400">Estado:</span>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="bg-white dark:bg-[#1e293b] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs rounded-xl px-3 py-2 outline-none font-bold focus:ring-2 focus:ring-[var(--primary)]"
              >
                <option value="all">Todos los estados</option>
                <option value="asistidos">Asistidos / Presentó</option>
                <option value="programados">Agendados / Programados</option>
                <option value="ausentes">Inasistencias / Ausentes</option>
              </select>
            </div>
          </div>
        </div>

        {/* Lista de Entrenamientos */}
        <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
          {loading ? (
            <div className="py-12 flex justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--primary)]"></div>
            </div>
          ) : filteredTrainings.length === 0 ? (
            <div className="py-12 text-center text-gray-400 space-y-2">
              <Calendar className="mx-auto opacity-30" size={40} />
              <p className="text-sm font-bold uppercase italic">No se encontraron entrenamientos con los filtros seleccionados.</p>
            </div>
          ) : (
            filteredTrainings.map((trn) => {
              const isPresent = trn.estado === 'presente';
              const isLate = trn.estado === 'tarde';
              const isAbsent = trn.estado === 'ausente';
              const isScheduled = trn.estado === 'programado';

              return (
                <div 
                  key={trn.id}
                  className="p-5 rounded-3xl bg-white dark:bg-[#111827] border border-gray-100 dark:border-white/5 space-y-3 hover:border-gray-300 dark:hover:border-white/20 transition-all shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-indigo-500/10 text-indigo-500 border-none font-black italic text-[9px] uppercase px-2.5 py-0.5 rounded-md">
                          {trn.tipo}
                        </Badge>
                        <span className="text-xs font-bold text-gray-400 flex items-center gap-1">
                          <Calendar size={13} /> {trn.fecha}
                        </span>
                        {trn.hora_inicio && (
                          <span className="text-xs font-bold text-gray-400 flex items-center gap-1">
                            <Clock size={13} /> {trn.hora_inicio} {trn.hora_fin ? `- ${trn.hora_fin}` : ''}
                          </span>
                        )}
                      </div>
                      <h4 className="text-base font-black text-gray-900 dark:text-white uppercase italic leading-tight">
                        {trn.titulo}
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        📍 {trn.ubicacion}
                      </p>
                    </div>

                    {/* Badge de Estado */}
                    <div className="flex items-center gap-3 shrink-0">
                      {isPresent && (
                        <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 px-3 py-1.5 rounded-2xl">
                          <CheckCircle2 size={16} />
                          <span className="text-xs font-black uppercase italic">Asistió</span>
                          {trn.puntaje_total !== null && trn.puntaje_total !== undefined && (
                            <span className="bg-emerald-500 text-white font-mono text-[10px] font-black px-2 py-0.5 rounded-full ml-1">
                              {trn.puntaje_total}%
                            </span>
                          )}
                        </div>
                      )}

                      {isLate && (
                        <div className="flex items-center gap-2 bg-amber-500/10 text-amber-500 border border-amber-500/20 px-3 py-1.5 rounded-2xl">
                          <AlertCircle size={16} />
                          <span className="text-xs font-black uppercase italic">Llegó Tarde</span>
                          {trn.puntaje_total !== null && trn.puntaje_total !== undefined && (
                            <span className="bg-amber-500 text-white font-mono text-[10px] font-black px-2 py-0.5 rounded-full ml-1">
                              {trn.puntaje_total}%
                            </span>
                          )}
                        </div>
                      )}

                      {isAbsent && (
                        <div className="flex items-center gap-2 bg-red-500/10 text-red-500 border border-red-500/20 px-3 py-1.5 rounded-2xl">
                          <XCircle size={16} />
                          <span className="text-xs font-black uppercase italic">Ausente</span>
                        </div>
                      )}

                      {isScheduled && (
                        <div className="flex items-center gap-2 bg-blue-500/10 text-blue-500 border border-blue-500/20 px-3 py-1.5 rounded-2xl">
                          <Calendar size={16} />
                          <span className="text-xs font-black uppercase italic">Agendado</span>
                        </div>
                      )}

                      {!isPresent && !isLate && !isAbsent && !isScheduled && (
                        <div className="flex items-center gap-2 bg-gray-500/10 text-gray-400 border border-gray-500/20 px-3 py-1.5 rounded-2xl">
                          <span className="text-xs font-black uppercase italic">Sin Registro</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Evaluaciones y Notas si existen */}
                  {trn.evaluaciones && trn.evaluaciones.length > 0 && (
                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {trn.evaluaciones.map((ev: any, idx: number) => (
                        <div key={idx} className="bg-gray-50 dark:bg-white/5 p-2 rounded-xl text-[10px]">
                          <p className="font-bold text-gray-500 uppercase truncate">{ev.objetivo}</p>
                          <p className="font-black text-gray-900 dark:text-white mt-0.5">{ev.puntaje} / 5</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {trn.notas && (
                    <div className="p-3 bg-gray-50 dark:bg-white/5 rounded-2xl text-xs italic text-gray-600 dark:text-gray-300">
                      💬 <span className="font-bold uppercase text-[9px] text-gray-400 not-italic mr-1">Observaciones:</span> "{trn.notas}"
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
