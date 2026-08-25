import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Trophy, MapPin, Clock, Users, Shield, 
  Calendar as CalendarIcon, LayoutDashboard,
  ArrowUpRight, User, Activity, CheckCircle2
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export default function CoachDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Metrics State
  const [metrics, setMetrics] = useState({
    equiposCount: 0,
    jugadoresCount: 0,
    agendadosCount: 0,
    calificadosCount: 0,
    asistenciaRate: 0
  });

  useEffect(() => {
    if (profile?.id) {
      fetchCoachData();
    }
  }, [profile?.id]);

  const fetchCoachData = async () => {
    try {
      setLoading(true);
      
      if (!profile?.id) {
        setTeams([]);
        return;
      }

      // 1. Get assigned team IDs for coach from equipo_entrenadores
      const { data: assignments, error: assError } = await supabase
        .from('equipo_entrenadores')
        .select('equipo_id')
        .eq('entrenador_id', profile.id);

      if (assError) throw assError;

      const teamIds = (assignments || []).map(a => a.equipo_id).filter(Boolean);

      if (teamIds.length === 0) {
        setTeams([]);
        setMetrics({
          equiposCount: 0,
          jugadoresCount: 0,
          agendadosCount: 0,
          calificadosCount: 0,
          asistenciaRate: 0
        });
        setLoading(false);
        return;
      }

      // 2. Fetch full data for assigned teams STRICTLY belonging to the coach's club
      let query = supabase
        .from('equipos')
        .select(`
          *,
          sede:club_sedes(nombre),
          deportistas:deportistas(count)
        `)
        .in('id', teamIds);

      if (profile.club_id) {
        query = query.eq('club_id', profile.club_id);
      }

      const { data: fullTeams, error: teamsError } = await query;
      let enrichedTeams: any[] = [];

      if (teamsError) {
        console.warn("Error with joins in CoachDashboard, falling back to simple query:", teamsError);
        let fallbackQuery = supabase
          .from('equipos')
          .select('*')
          .in('id', teamIds);

        if (profile.club_id) {
          fallbackQuery = fallbackQuery.eq('club_id', profile.club_id);
        }

        const { data: simpleTeams, error: sError } = await fallbackQuery;
        
        if (sError) throw sError;
        
        enrichedTeams = await Promise.all((simpleTeams || []).map(async (t) => {
          const [pCount, sName] = await Promise.all([
            supabase
              .from('deportistas')
              .select('*', { count: 'exact', head: true })
              .or(`equipo_id.eq.${t.id},equipo_id_2.eq.${t.id},equipo_id_3.eq.${t.id}`),
            t.sede_id ? supabase.from('club_sedes').select('nombre').eq('id', t.sede_id).single() : { data: null }
          ]);
          return {
            ...t,
            deportistasCount: pCount.count || 0,
            sedeName: sName.data?.nombre || 'General'
          };
        }));
      } else {
        enrichedTeams = await Promise.all((fullTeams || []).map(async (t) => {
          const { count } = await supabase
            .from('deportistas')
            .select('*', { count: 'exact', head: true })
            .or(`equipo_id.eq.${t.id},equipo_id_2.eq.${t.id},equipo_id_3.eq.${t.id}`);

          return {
            ...t,
            deportistasCount: count || 0,
            sedeName: t.sede?.nombre || 'General'
          };
        }));
      }

      setTeams(enrichedTeams);

      // 3. FETCH METRICS FOR COACH (Jugadores a su cargo, entrenamientos agendados vs calificados, eficacia)
      const validTeamIds = enrichedTeams.map(t => t.id);
      let totalPlayers = 0;

      if (validTeamIds.length > 0) {
        const { data: teamPlayers } = await supabase
          .from('deportistas')
          .select('id')
          .or(
            validTeamIds
              .map(id => `equipo_id.eq.${id},equipo_id_2.eq.${id},equipo_id_3.eq.${id}`)
              .join(',')
          );

        if (teamPlayers) {
          totalPlayers = new Set(teamPlayers.map(p => p.id)).size;
        }
      }
      
      let agendadosCount = 0;
      let calificadosCount = 0;
      let asistenciaRate = 0;

      if (validTeamIds.length > 0) {
        const { data: agendaEvents } = await supabase
          .from('agenda_deportiva')
          .select('id')
          .in('equipo_id', validTeamIds);

        const eventIds = (agendaEvents || []).map(e => e.id);
        agendadosCount = eventIds.length;

        if (eventIds.length > 0) {
          const { data: asistData } = await supabase
            .from('asistencia')
            .select('evento_id, estado, puntaje_total, evaluaciones')
            .in('evento_id', eventIds);

          if (asistData && asistData.length > 0) {
            const evaluatedEventIds = new Set(
              asistData
                .filter(a => a.estado !== null || (a.evaluaciones && Array.isArray(a.evaluaciones) && a.evaluaciones.length > 0))
                .map(a => a.evento_id)
            );
            calificadosCount = evaluatedEventIds.size;

            const attended = asistData.filter(a => ['presente', 'tarde'].includes(a.estado)).length;
            const validTotal = asistData.filter(a => ['presente', 'tarde', 'ausente'].includes(a.estado)).length;
            asistenciaRate = validTotal > 0 ? Math.round((attended / validTotal) * 100) : 0;
          }
        }
      }

      setMetrics({
        equiposCount: enrichedTeams.length,
        jugadoresCount: totalPlayers,
        agendadosCount,
        calificadosCount,
        asistenciaRate
      });

    } catch (err) {
      console.error("Error in CoachDashboard:", err);
      setTeams([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[var(--primary)]"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in">
      {/* Encabezado Principal */}
      <div className="flex flex-col md:flex-row md:flex-wrap lg:flex-nowrap justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="p-4 bg-[var(--primary-10)] rounded-2xl">
            <Shield className="w-8 h-8 text-[var(--primary)]" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase italic tracking-tighter leading-none">
              Panel del Entrenador
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
              Métricas e Información de Equipos Asignados
            </p>
          </div>
        </div>
      </div>

      {/* TARJETAS DE MÉTRICAS DEL ENTRENADOR */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Métrica 1: Equipos a Cargo */}
        <div className="p-6 rounded-[32px] bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Equipos a Cargo</span>
            <div className="p-3 bg-indigo-50 dark:bg-white/5 text-indigo-600 dark:text-[var(--primary)] rounded-2xl">
              <Shield size={20} />
            </div>
          </div>
          <p className="text-3xl font-black text-gray-900 dark:text-white italic font-mono leading-none">
            {metrics.equiposCount}
          </p>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Equipos asignados</p>
        </div>

        {/* Métrica 2: Jugadores a su Cargo */}
        <div className="p-6 rounded-[32px] bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Jugadores a su Cargo</span>
            <div className="p-3 bg-blue-50 dark:bg-white/5 text-blue-600 dark:text-blue-400 rounded-2xl">
              <Users size={20} />
            </div>
          </div>
          <p className="text-3xl font-black text-gray-900 dark:text-white italic font-mono leading-none">
            {metrics.jugadoresCount}
          </p>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Deportistas inscritos</p>
        </div>

        {/* Métrica 3: Entrenamientos Agendados vs Ya Calificados */}
        <div className="p-6 rounded-[32px] bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Entrenamientos</span>
            <div className="p-3 bg-emerald-50 dark:bg-white/5 text-emerald-600 dark:text-emerald-400 rounded-2xl">
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-black text-emerald-500 italic font-mono leading-none">
              {metrics.calificadosCount}
            </p>
            <span className="text-sm font-black text-gray-400 italic">/ {metrics.agendadosCount}</span>
          </div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Calificados vs. Agendados</p>
        </div>

        {/* Métrica 4: Eficacia Asistencias */}
        <div className="p-6 rounded-[32px] bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Eficacia Asistencias</span>
            <div className="p-3 bg-purple-50 dark:bg-white/5 text-purple-600 dark:text-purple-400 rounded-2xl">
              <Activity size={20} />
            </div>
          </div>
          <p className="text-3xl font-black text-[var(--primary)] italic font-mono leading-none">
            {metrics.asistenciaRate}%
          </p>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Promedio de asistencia</p>
        </div>
      </div>

      {/* SECCIÓN DE EQUIPOS */}
      <div className="space-y-4">
        <h2 className="text-xl font-black text-gray-900 dark:text-white uppercase italic tracking-tight">
          Mis Equipos Asignados
        </h2>

        {teams.length === 0 ? (
          <div className="bg-white dark:bg-[#1e1f24] rounded-[40px] p-12 text-center border border-gray-100 dark:border-white/5">
            <div className="w-20 h-20 bg-gray-50 dark:bg-white/5 rounded-full flex items-center justify-center mx-auto mb-6">
              <Users className="w-10 h-10 text-gray-300" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 italic uppercase">No tienes equipos asignados</h3>
            <p className="text-gray-500 max-w-sm mx-auto text-sm">Contacta al administrador del club para que te vincule a un equipo.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teams.map((team) => (
              <div 
                key={team.id}
                className="group bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 rounded-[40px] overflow-hidden hover:border-[var(--primary)] transition-all duration-500 shadow-sm hover:shadow-2xl hover:-translate-y-1"
              >
                <div className="p-8 space-y-6">
                  <div className="flex justify-between items-start">
                    <div className="space-y-1">
                      <Badge className="text-[9px] font-black uppercase tracking-widest bg-gray-900 dark:bg-black text-[var(--primary)] border-[var(--primary-30)] shadow-sm leading-none py-1">
                        {team.codigo}
                      </Badge>
                      <h3 className="text-2xl font-black text-gray-900 dark:text-white uppercase italic tracking-tighter leading-tight group-hover:text-[var(--primary)] transition-colors line-clamp-2">
                        {team.nombre}
                      </h3>
                    </div>
                    <div className="p-3 bg-gray-50 dark:bg-white/5 rounded-2xl">
                      <Trophy className="w-6 h-6 text-gray-300 group-hover:text-[var(--primary)] transition-colors" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-[24px]">
                      <div className="flex items-center gap-2 text-gray-400 mb-1">
                        <Users size={12} />
                        <span className="text-[8px] font-black uppercase tracking-widest">Jugadores Plantel</span>
                      </div>
                      <p className="text-lg font-black text-gray-900 dark:text-white italic">
                        {team.deportistasCount || 0}
                      </p>
                    </div>
                    <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-[24px]">
                      <div className="flex items-center gap-2 text-gray-400 mb-1">
                        <MapPin size={12} />
                        <span className="text-[8px] font-black uppercase tracking-widest">Sede</span>
                      </div>
                      <p className="text-lg font-black text-gray-900 dark:text-white italic truncate" title={team.sedeName}>
                        {team.sedeName}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-100 dark:border-white/5 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Categoría / Nivel</span>
                    <Badge variant="default" className="text-[9px] font-black uppercase italic bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300 border-none">
                      {team.nivel_habilidad || 'General'}
                    </Badge>
                  </div>

                  <Button 
                    onClick={() => navigate(`/coach/teams/${team.id}`)}
                    className="w-full bg-gray-900 hover:bg-black text-white dark:bg-white dark:text-black dark:hover:bg-gray-200 h-12 rounded-2xl font-black italic uppercase text-xs tracking-wider flex items-center justify-center gap-2 shadow-lg"
                  >
                    Ver Detalles del Equipo <ArrowUpRight size={16} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
